import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'yaml';
import { readAtom, readSitemap } from './xml.mjs';

const origin = 'https://nostalgia.mooon.com.br';
const blogId = 'tag:blogger.com,1999:blog-1758119818593762462';
const postId = /^tag:blogger\.com,1999:blog-1758119818593762462\.post-\d+$/;
const postPath = /^\/\d{4}\/(?:0[1-9]|1[0-2])\/(?:[a-zA-Z0-9_.-]|%[a-fA-F0-9]{2})+\.html$/;
const pagePath = /^\/p\/(?:[a-zA-Z0-9_.-]|%[a-fA-F0-9]{2})+\.html$/;
const timestampPattern = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const positiveInteger = /^[1-9]\d*$/;
const linkedReason = 'Permalink do Blog Nostalgia referenciado por verbete publicado.';
const reviewReason = 'Fonte associada a material editorial em preparação. A publicação do verbete depende de revisão.';
const pendingReason = 'Publicado no blog e preservado no índice. A triagem editorial para um possível verbete está pendente.';

export const publicFeedUrl = `${origin}/feeds/posts/default?alt=atom&max-results=500`;
export const publicSitemapUrl = `${origin}/sitemap.xml`;
export const publicPagesSitemapUrl = `${origin}/sitemap-pages.xml`;

function permalink(value, type = 'post') {
  if (typeof value !== 'string' || !/^https?:\/\//.test(value)) return;
  try {
    const url = new URL(value);
    if (url.host !== new URL(origin).host || url.username || url.password || url.hash) return;
    if (url.search && !/^\?m=[01]$/.test(url.search)) return;
    if (!(type === 'post' ? postPath : pagePath).test(url.pathname) || /%(?:2f|5c)/i.test(url.pathname)) return;
    const originalPath = /^https?:\/\/[^/]+([^?]*)/.exec(value)?.[1];
    if (originalPath !== url.pathname) return;
    return `${origin}${url.pathname}`;
  } catch {
    return;
  }
}

function isTimestamp(value) {
  const date = timestampPattern.exec(value)?.[1];
  if (!date || !Number.isFinite(Date.parse(value))) return false;
  const calendarDate = new Date(`${date}T00:00:00.000Z`);
  return Number.isFinite(calendarDate.valueOf()) && calendarDate.toISOString().slice(0, 10) === date;
}

function unique(values) {
  return [...new Set(values)].sort();
}

async function inspectedSitemap(file, type) {
  if (!file) return null;
  const links = await readSitemap(file);
  const urls = new Set(links.map((url) => permalink(url, type)));
  if (urls.has(undefined)) throw new Error('Sitemap: contém URLs que não são permalinks do Blog Nostalgia.');
  return { urls, rowCount: links.length, duplicateCount: links.length - urls.size };
}

function combinePages(pages) {
  const ordered = [...pages].sort((a, b) => Number(a.totals.startIndex) - Number(b.totals.startIndex));
  const [first] = ordered;
  const reported = first?.totals.totalResults;
  if (!/^\d+$/.test(reported)) throw new Error('Atom público: total de resultados ausente ou inválido.');
  const rows = [];
  for (const [index, page] of ordered.entries()) {
    const { totalResults, startIndex, itemsPerPage } = page.totals;
    if (page.id !== blogId) throw new Error('Atom público: ID de blog inesperado.');
    if (!isTimestamp(page.updated) || Date.parse(page.updated) !== Date.parse(first.updated)) {
      throw new Error('Atom público: datas de captura incompatíveis entre páginas.');
    }
    if (totalResults !== reported || Number(startIndex) !== rows.length + 1 || !positiveInteger.test(itemsPerPage) ||
        page.rows.length > Number(itemsPerPage) || page.hasNext !== (index < ordered.length - 1)) {
      throw new Error('Atom público: os arquivos não comprovam a paginação completa do feed.');
    }
    rows.push(...page.rows);
  }
  if (rows.length !== Number(reported)) throw new Error('Atom público: total de resultados difere do total capturado.');
  return { rows, updated: first.updated, totalReported: Number(reported), pageCount: ordered.length };
}

function publicPosts(feed, sitemap) {
  const candidatesById = new Map();
  for (const row of feed.rows) {
    const links = unique(row.links);
    if (!links.length || links.some((url) => !permalink(url)) || !postId.test(row.id) ||
        !row.title || !isTimestamp(row.published) || !isTimestamp(row.updated)) {
      throw new Error('Atom público: registro com ID, título, permalink ou datas inválidos.');
    }
    const candidates = candidatesById.get(row.id) ?? [];
    for (const url of links) candidates.push({ row, originalUrl: url, canonicalUrl: permalink(url) });
    candidatesById.set(row.id, candidates);
  }

  const idsByUrl = new Map();
  const posts = [];
  for (const [id, candidates] of candidatesById) {
    const urls = unique(candidates.map(({ canonicalUrl }) => canonicalUrl));
    const canonicals = urls.length === 1 ? urls : urls.filter((url) => sitemap?.urls.has(url));
    if (canonicals.length !== 1) throw new Error('Atom público: o sitemap não resolve permalinks concorrentes para um mesmo ID.');
    const [canonicalUrl] = canonicals;
    if (idsByUrl.has(canonicalUrl)) throw new Error('Atom público: IDs diferentes reivindicam o mesmo permalink.');
    idsByUrl.set(canonicalUrl, id);

    const matches = candidates.filter((candidate) => candidate.canonicalUrl === canonicalUrl);
    matches.sort((a, b) => Date.parse(b.row.updated) - Date.parse(a.row.updated) ||
      Number(b.originalUrl === canonicalUrl) - Number(a.originalUrl === canonicalUrl));
    const { row, originalUrl } = matches[0];
    posts.push({
      blogger_id: id,
      title: row.title,
      published_at: row.published,
      updated_at: row.updated,
      canonical_url: canonicalUrl,
      authors: unique(row.authors),
      tags: unique(row.tags),
      original_url: originalUrl,
      observed_url_variants: unique(candidates.map((candidate) => candidate.originalUrl)).filter((url) => url !== canonicalUrl),
      content_hash: row.contentHash ?? null,
    });
  }
  posts.sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at) || a.blogger_id.localeCompare(b.blogger_id));
  return { idsByUrl, posts };
}

function compareBackup(feed, posts) {
  if (!feed) return null;
  if (feed.id !== blogId) throw new Error('Takeout Atom: ID de blog inesperado.');
  if (feed.rows.some((row) => !row.type || !row.status)) throw new Error('Takeout Atom: tipo ou status Blogger ausente.');
  const report = {
    status: 'inspected',
    record_count: feed.rows.length,
    published_post_count: 0,
    excluded_draft_post_count: 0,
    excluded_draft_page_count: 0,
    excluded_other_record_count: 0,
    invalid_published_post_metadata_count: 0,
    duplicate_published_id_count: 0,
    duplicate_published_permalink_count: 0,
    matched_public_ids: 0,
    public_only_count: 0,
    takeout_only_count: 0,
    metadata_differences: [],
  };
  const byId = new Map();
  const idsByUrl = new Map();
  for (const row of feed.rows) {
    const trashed = !['', '0', 'false', 'no'].includes((row.trashed ?? '').toLowerCase());
    if (!trashed && row.status === 'DRAFT' && row.type === 'POST') {
      report.excluded_draft_post_count++;
    } else if (!trashed && row.status === 'DRAFT' && row.type === 'PAGE') {
      report.excluded_draft_page_count++;
    } else if (trashed || row.type !== 'POST' || row.status !== 'LIVE') {
      report.excluded_other_record_count++;
    } else {
      report.published_post_count++;
      const urls = unique(row.links.concat(row.filename ? [origin + row.filename] : [])
        .map((url) => permalink(url)).filter(Boolean));
      if (!postId.test(row.id) || urls.length !== 1 || !row.title || !isTimestamp(row.published) || !isTimestamp(row.updated)) {
        report.invalid_published_post_metadata_count++;
        continue;
      }
      const [url] = urls;
      const previousId = idsByUrl.get(url);
      if (previousId && previousId !== row.id) report.duplicate_published_permalink_count++;
      idsByUrl.set(url, row.id);
      const previous = byId.get(row.id);
      if (previous) report.duplicate_published_id_count++;
      if (!previous || Date.parse(row.updated) > Date.parse(previous.updated)) byId.set(row.id, { ...row, url });
    }
  }

  for (const post of posts) {
    const backup = byId.get(post.blogger_id);
    if (!backup) {
      report.public_only_count++;
      continue;
    }
    report.matched_public_ids++;
    byId.delete(post.blogger_id);
    const differences = [];
    if (backup.url !== post.canonical_url) differences.push('canonical_url');
    if (backup.title !== post.title) differences.push('title');
    if (Date.parse(backup.published) !== Date.parse(post.published_at)) differences.push('published_at');
    if (Date.parse(backup.updated) !== Date.parse(post.updated_at)) differences.push('updated_at');
    if (differences.length) report.metadata_differences.push({ canonical_url: post.canonical_url, fields: differences });
  }
  report.takeout_only_count = byId.size;
  return report;
}

async function readEditorialRefs(directory, idsByUrl) {
  const published = new Map();
  const inPreparation = new Set();
  const report = { reference_count: 0, exact_reference_count: 0, url_variant_count: 0, unmatched_reference_count: 0 };
  for (const file of (await readdir(directory)).sort()) {
    if (!/\.mdx?$/.test(file)) continue;
    const text = await readFile(join(directory, file), 'utf8');
    const frontmatter = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)?.[1];
    if (!frontmatter) throw new Error(`Frontmatter ausente em ${file}.`);
    let data;
    try {
      data = parse(frontmatter, { schema: 'core' });
    } catch {
      throw new Error(`Frontmatter YAML inválido em ${file}.`);
    }
    const { id, status, blog_refs: refs } = data ?? {};
    if (!Array.isArray(refs) || !id || !status) throw new Error(`Metadados editoriais incompletos em ${file}.`);
    for (const ref of refs) {
      report.reference_count++;
      if (!idsByUrl.has(ref)) {
        if (idsByUrl.has(permalink(ref))) report.url_variant_count++;
        else report.unmatched_reference_count++;
        if (status === 'published') throw new Error(`blog_refs sem permalink canônico do índice em ${file}.`);
        continue;
      }
      report.exact_reference_count++;
      if (status === 'published') published.set(ref, [...new Set([...(published.get(ref) ?? []), id])].sort());
      else inPreparation.add(ref);
    }
  }
  return { published, inPreparation, report };
}

export async function reconcileBlog({ publicAtom, takeout, sitemap, pagesSitemap, checkedAt, entriesDirectory }) {
  const [publicPages, backup, postsSitemap, pages] = await Promise.all([
    Promise.all(publicAtom.map((file) => readAtom(file))), takeout ? readAtom(takeout, { isBackup: true }) : null,
    inspectedSitemap(sitemap, 'post'), inspectedSitemap(pagesSitemap, 'page'),
  ]);
  const feed = combinePages(publicPages);
  const { idsByUrl, posts } = publicPosts(feed, postsSitemap);
  const { published, inPreparation, report: editorialRefs } = await readEditorialRefs(entriesDirectory, idsByUrl);
  const entries = [];
  const records = [];
  for (const post of posts) {
    const { original_url, observed_url_variants, content_hash, ...metadata } = post;
    const entryIds = published.get(post.canonical_url) ?? [];
    const hasArticle = entryIds.length > 0;
    const reason = hasArticle ? linkedReason : inPreparation.has(post.canonical_url) ? reviewReason : pendingReason;
    const disposition = hasArticle ? 'article_linked' : 'source_index_only';
    entries.push({ ...metadata, disposition, reason, entry_ids: entryIds });
    records.push({
      source_id: post.blogger_id,
      original_url,
      canonical_url: post.canonical_url,
      title: post.title,
      authors: post.authors,
      published_at: post.published_at,
      updated_at: post.updated_at,
      content_hash,
      observed_url_variants,
      entity_ids: entryIds,
      planned_entry_ids: [],
      published_entry_ids: entryIds,
      disposition,
      media_status: 'not_republished',
      verification_status: postsSitemap?.urls.has(post.canonical_url) ? 'public_atom_and_sitemap' : 'public_atom',
      reason_if_non_article: hasArticle ? null : reason,
      checked_at: checkedAt,
    });
  }

  const sitemapOnly = postsSitemap ? [...postsSitemap.urls].filter((url) => !idsByUrl.has(url)) : [];
  const atomOnly = postsSitemap ? posts.filter((post) => !postsSitemap.urls.has(post.canonical_url)) : [];
  const sources = {
    public_atom: {
      url: publicFeedUrl, status: 'complete', total_reported: feed.totalReported, page_count: feed.pageCount,
      observed_count: feed.rows.length, unique_post_count: posts.length, duplicate_id_count: feed.rows.length - posts.length,
    },
    public_sitemap: postsSitemap ? {
      url: publicSitemapUrl, status: 'inspected', observed_count: postsSitemap.rowCount, unique_post_count: postsSitemap.urls.size,
      duplicate_url_count: postsSitemap.duplicateCount, sitemap_only_urls: sitemapOnly, atom_only_urls: atomOnly.map((post) => post.canonical_url),
    } : { url: publicSitemapUrl, status: 'not_supplied' },
    public_page_sitemap: pages ? {
      url: publicPagesSitemapUrl, status: 'inspected', observed_count: pages.rowCount, unique_page_count: pages.urls.size,
    } : { url: publicPagesSitemapUrl, status: 'not_supplied' },
    takeout_atom: compareBackup(backup, posts) ?? { status: 'not_supplied' },
  };

  return {
    catalog: { retrieved_at: checkedAt, source_url: publicFeedUrl, feed_updated_at: feed.updated, published_entry_count: posts.length, entries },
    manifest: {
      schema_version: 1,
      checked_at: checkedAt,
      hash_basis: 'sha256 do texto do elemento Atom content type=html, com entidades XML decodificadas, do feed público',
      sources,
      editorial_refs: editorialRefs,
      totals: {
        reconciled_public_posts: records.length,
        posts_linked_to_published_entries: published.size,
        posts_linked_to_unpublished_entries_only: [...inPreparation].filter((url) => !published.has(url)).length,
        posts_in_source_index_only: records.length - published.size,
        posts_pending_editorial_triage: records.length - new Set([...published.keys(), ...inPreparation]).size,
      },
      records,
    },
  };
}
