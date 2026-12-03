import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { reconcileBlog } from './reconcile.mjs';

const blogId = 'tag:blogger.com,1999:blog-1758119818593762462';
const origin = 'https://nostalgia.mooon.com.br';
const first = `${origin}/2025/01/primeiro.html`;
const second = `${origin}/2025/01/segundo.html`;
const earlierLink = `${origin}/2024/12/caminho-anterior.html`;
const time = '2025-01-01T12:00:00.000Z';

function feed(body) {
  return `<feed xmlns="http://www.w3.org/2005/Atom" xmlns:b="http://schemas.google.com/blogger/2018"
    xmlns:o="http://a9.com/-/spec/opensearchrss/1.0/">
    <id>${blogId}</id><updated>${time}</updated>${body}</feed>`;
}

function publicFeed(entries, { total = entries.length, start = 1, next = false } = {}) {
  return feed(`<o:totalResults>${total}</o:totalResults><o:startIndex>${start}</o:startIndex>
    <o:itemsPerPage>${entries.length}</o:itemsPerPage>${next ? '<link rel="next" href="/next"/>' : ''}${entries.join('')}`);
}

function post(id, metadata) {
  return `<entry><id>${blogId}.post-${id}</id>${metadata}<published>${time}</published><updated>${time}</updated></entry>`;
}

function publicPost(id, url) {
  return post(id, `<title>Exemplo ${id}</title><link rel="alternate" type="text/html" href="${url}"/>
    <author><name>Crédito público</name><email>sem-republicacao@example.invalid</email></author>
    <content type="html">&lt;p&gt;Texto &amp;amp; marcas&lt;/p&gt;</content>`);
}

function backupPost(id, { title, status, type = 'POST', path = '' }) {
  return post(id, `<b:type>${type}</b:type><b:status>${status}</b:status><b:trashed/>
    <b:filename>${path}</b:filename><title>${title}</title><content type="html">Privado</content>`);
}

async function fixture(t) {
  const directory = await mkdtemp(join(process.cwd(), '.nostalgiabr-import-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const entriesDirectory = join(directory, 'entries');
  await mkdir(entriesDirectory);
  const save = async (name, text) => {
    const file = join(directory, name);
    await writeFile(file, text);
    return file;
  };
  const sources = { checkedAt: '2025-01-01', entriesDirectory };
  return { save, sources };
}

test('reconciles snapshots without disclosing drafts, private metadata, or article bodies', async (t) => {
  const { save, sources } = await fixture(t);
  const publicAtom = await save('public.atom', publicFeed([publicPost(1, first), publicPost(2, second)]));
  const takeout = await save('takeout.atom', feed([
    backupPost(1, { title: 'Exemplo 1', status: 'LIVE', path: '/2025/01/primeiro.html' }),
    backupPost(2, { title: 'Exemplo 2 antigo', status: 'LIVE', path: '/2025/01/segundo.html' }),
    backupPost(3, { title: 'Rascunho privado', status: 'DRAFT', path: '/2025/01/rascunho.html' }),
    backupPost(4, { title: 'Página privada', type: 'PAGE', status: 'DRAFT' }),
  ].join('')));
  await save('entries/first.md', `---\nid: first\nstatus: published\nblog_refs: ["${first}"]\n---\n`);
  await save('entries/draft.md', `---\nid: draft-private\nstatus: review\nblog_refs:\n  - ${second}\n---\n`);

  const { catalog, manifest } = await reconcileBlog({ ...sources, publicAtom: [publicAtom], takeout });
  assert.equal(catalog.published_entry_count, 2);
  assert.deepEqual(catalog.entries.map((entry) => [entry.disposition, entry.entry_ids]), [
    ['article_linked', ['first']], ['source_index_only', []],
  ]);
  assert.deepEqual(manifest.sources.takeout_atom.metadata_differences, [{ canonical_url: second, fields: ['title'] }]);
  assert.equal(manifest.sources.takeout_atom.excluded_draft_post_count, 1);
  assert.equal(manifest.sources.takeout_atom.excluded_draft_page_count, 1);
  assert.equal(manifest.records[0].content_hash, 'sha256:' + createHash('sha256').update('<p>Texto &amp; marcas</p>').digest('hex'));
  const output = JSON.stringify({ catalog, manifest });
  assert.doesNotMatch(output, /Rascunho privado|Página privada|Texto &amp; marcas|draft-private|example\.invalid|Exemplo 2 antigo/);
  assert.match(output, /Crédito público/);
});

test('requires continuous pagination and deduplicates Blogger IDs with confirmed permalinks', async (t) => {
  const { save, sources } = await fixture(t);
  const page1 = await save('first.atom', publicFeed([publicPost(1, first)], { total: 2, next: true }));
  const page2 = await save('second.atom', publicFeed([publicPost(1, earlierLink)], { total: 2, start: 2 }));
  const sitemap = await save('sitemap.xml', `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
    <url><loc>${first}</loc></url></urlset>`);

  await assert.rejects(reconcileBlog({ ...sources, publicAtom: [page1], sitemap }), /paginação completa/);
  const { manifest } = await reconcileBlog({ ...sources, publicAtom: [page2, page1], sitemap });
  assert.equal(manifest.sources.public_atom.page_count, 2);
  assert.equal(manifest.sources.public_atom.duplicate_id_count, 1);
  assert.equal(manifest.records[0].canonical_url, first);
  assert.deepEqual(manifest.records[0].observed_url_variants, [earlierLink]);
  assert.equal(manifest.records[0].verification_status, 'public_atom_and_sitemap');
});

test('rejects two IDs claiming the same permalink and variants in published blog_refs', async (t) => {
  const { save, sources } = await fixture(t);
  const conflicted = await save('conflicted.atom', publicFeed([publicPost(1, first), publicPost(2, first)]));
  await assert.rejects(reconcileBlog({ ...sources, publicAtom: [conflicted] }), /IDs diferentes/);

  const publicAtom = await save('public.atom', publicFeed([publicPost(1, first)]));
  await save('entries/variant.md', `---\nid: variant\nstatus: published\nblog_refs: ["${first}?m=1"]\n---\n`);
  await assert.rejects(reconcileBlog({ ...sources, publicAtom: [publicAtom] }), /blog_refs sem permalink canônico/);
});

test('rejects DTD, invalid XML, and Takeout records presented as a public feed', async (t) => {
  const { save, sources } = await fixture(t);
  const fileWithDtd = await save('dtd.atom', `<!DOCTYPE feed [<!ENTITY example SYSTEM "file:///invalid">]>${feed('')}`);
  const malformed = await save('malformed.atom', feed('<entry>'));
  const mislabeled = await save('mislabeled.atom', publicFeed([backupPost(1, { title: 'Privado', status: 'DRAFT' })]));
  await assert.rejects(reconcileBlog({ ...sources, publicAtom: [fileWithDtd] }), /DTD proibido/);
  await assert.rejects(reconcileBlog({ ...sources, publicAtom: [malformed] }), /XML inválido/);
  await assert.rejects(reconcileBlog({ ...sources, publicAtom: [mislabeled] }), /metadados privados/);
});
