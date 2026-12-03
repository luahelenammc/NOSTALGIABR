import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { SaxesParser } from 'saxes';

const atom = 'http://www.w3.org/2005/Atom';
const blogger = 'http://schemas.google.com/blogger/2018';
const app = 'http://www.w3.org/2007/app';
const openSearch = 'http://a9.com/-/spec/opensearchrss/1.0/';
const sitemap = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const bloggerTagScheme = 'http://www.blogger.com/atom/ns#';
const publicFields = new Set(['id', 'title', 'published', 'updated']);
const backupFields = new Set(['type', 'status', 'trashed', 'filename']);

function attribute(tag, name) {
  return tag.attributes[name]?.value;
}

async function parseXml(file, label, handlers) {
  const parser = new SaxesParser({ xmlns: true });
  const stack = [];
  let field;

  parser.on('doctype', () => { throw new Error(`${label}: DTD proibido.`); });
  parser.on('error', () => { throw new Error(`${label}: XML inválido.`); });
  parser.on('opentag', (tag) => {
    if (stack.length >= 64) throw new Error(`${label}: XML com aninhamento excessivo.`);
    stack.push(tag);
    if (field) throw new Error(`${label}: metadado com marcação XML inesperada.`);

    const target = handlers.open(tag, stack);
    if (target) field = { ...target, depth: stack.length, value: '' };
  });
  const onText = (value) => {
    if (!field) return;
    if (field.hash) {
      field.hash.update(value);
      return;
    }
    if (field.value.length + value.length > 8192) throw new Error(`${label}: metadado excede o limite de tamanho.`);
    field.value += value;
  };
  parser.on('text', onText);
  parser.on('cdata', onText);
  parser.on('closetag', (tag) => {
    if (field?.depth === stack.length) {
      field.store(field.hash ? `sha256:${field.hash.digest('hex')}` : field.value.trim());
      field = undefined;
    }
    handlers.close(tag, stack);
    stack.pop();
  });

  const decoder = new TextDecoder('utf-8', { fatal: true });
  for await (const chunk of createReadStream(file)) parser.write(decoder.decode(chunk, { stream: true }));
  parser.write(decoder.decode()).close();
}

export async function readAtom(file, { isBackup = false } = {}) {
  const label = isBackup ? 'Takeout Atom' : 'Atom público';
  const feed = { rows: [], totals: {}, hasNext: false };
  let row;

  await parseXml(file, label, {
    open(tag, stack) {
      const { uri, local } = tag;
      const depth = stack.length;
      if (depth === 1 && (uri !== atom || local !== 'feed')) throw new Error(`${label}: esperava um feed Atom.`);
      if (depth === 2 && uri === atom) {
        if (local === 'entry') row = { links: [], authors: [], tags: [] };
        if (local === 'id' || local === 'updated') return { store: (value) => { feed[local] = value; } };
        if (local === 'link' && attribute(tag, 'rel') === 'next') feed.hasNext = true;
      }
      if (depth === 2 && uri === openSearch && ['totalResults', 'startIndex', 'itemsPerPage'].includes(local)) {
        return { store: (value) => { feed.totals[local] = value; } };
      }
      if (!row) return;

      if (depth === 3 && uri === blogger && backupFields.has(local)) {
        if (!isBackup) throw new Error('Atom público: metadados privados de Takeout no arquivo de entrada.');
        return { store: (value) => { row[local] = value; } };
      }
      if (depth === 4 && uri === app && local === 'draft' && stack[2].uri === app && stack[2].local === 'control') {
        if (!isBackup) throw new Error('Atom público: controle de rascunho no arquivo de entrada.');
      }
      if (!isBackup && depth === 4 && uri === atom && local === 'name' && stack[2].uri === atom && stack[2].local === 'author') {
        return { store: (value) => { if (value) row.authors.push(value); } };
      }
      if (depth !== 3 || uri !== atom) return;
      if (publicFields.has(local)) return { store: (value) => { row[local] = value; } };
      if (local === 'link') {
        const rel = attribute(tag, 'rel') ?? 'alternate';
        const type = attribute(tag, 'type');
        if (rel === 'alternate' && (!type || type === 'text/html') && attribute(tag, 'href')) {
          row.links.push(attribute(tag, 'href'));
        }
        if (isBackup && !attribute(tag, 'href')) return { store: (value) => { if (value) row.links.push(value); } };
      }
      if (!isBackup && local === 'content' && attribute(tag, 'type') === 'html') {
        return { hash: createHash('sha256'), store: (value) => { row.contentHash = value; } };
      }
      if (!isBackup && local === 'category' && attribute(tag, 'scheme') === bloggerTagScheme && attribute(tag, 'term')) {
        row.tags.push(attribute(tag, 'term'));
      }
    },
    close(tag, stack) {
      if (stack.length === 2 && tag.uri === atom && tag.local === 'entry') {
        feed.rows.push(row);
        row = undefined;
      }
    },
  });

  return feed;
}

export async function readSitemap(file) {
  const urls = [];
  await parseXml(file, 'Sitemap', {
    open(tag, stack) {
      if (stack.length === 1 && (tag.uri !== sitemap || tag.local !== 'urlset')) {
        throw new Error('Sitemap: esperava um urlset. Forneça o sitemap de URLs, não um índice de sitemaps.');
      }
      if (stack.length === 3 && stack[1].uri === sitemap && stack[1].local === 'url' && tag.uri === sitemap && tag.local === 'loc') {
        return { store: (value) => urls.push(value) };
      }
    },
    close() {},
  });
  return urls;
}
