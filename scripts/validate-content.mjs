import { lstat, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { z } from "astro/zod";
import { markdownToMdast } from "satteri";
import { parseDocument } from "yaml";
import { blogUrl, entrySchema, webUrl } from "../src/lib/entry-schema.ts";

export const projectRoot = fileURLToPath(new URL("../", import.meta.url));
export const entryDirectory = "src/content/entries";
export const sourceCatalogPath = "src/data/blog-sources.json";
export const markdownPathPattern = /^(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;

const timestamp = z.union([z.iso.date(), z.iso.datetime({ offset: true })]);
const sourceSchema = z.strictObject({
  blogger_id: z.string().regex(/^tag:blogger\.com,1999:blog-\d+\.post-\d+$/),
  title: z.string().trim().min(1),
  published_at: timestamp,
  updated_at: timestamp,
  canonical_url: blogUrl,
  authors: z.array(z.string().trim().min(1)).optional(),
  tags: z.array(z.string().trim().min(1)).optional(),
  disposition: z.enum(["article_linked", "source_index_only"]),
  reason: z.string().trim().min(1),
  entry_ids: z.array(z.string()).optional(),
});

const sourceCatalogSchema = z.strictObject({
  retrieved_at: timestamp,
  source_url: webUrl.refine((value) => URL.canParse(value) && new URL(value).origin === "https://nostalgia.mooon.com.br"),
  feed_updated_at: timestamp,
  published_entry_count: z.number().int().nonnegative(),
  entries: z.array(sourceSchema),
});

export function isDirectExecution(url) {
  return Boolean(process.argv[1] && pathToFileURL(process.argv[1]).href === url);
}

export function formatError(error) {
  return error instanceof AggregateError ? error.errors.map(formatError).join("\n") : (error.message ?? String(error));
}

function parsed(schema, input, origin) {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  throw new AggregateError(result.error.issues.map(({ path, message }) => (
    new Error(`${origin}${path.length ? ` › ${path.join(".")}` : ""}: ${message}`)
  )));
}

export function parseArticle(file, input) {
  if (!markdownPathPattern.test(file)) throw new Error(`Caminho de verbete inválido: ${file}`);
  const opening = /^(?:\uFEFF)?(?:[ \t]*\r?\n)*---[ \t]*\r?\n/.exec(input);
  const content = opening ? input.slice(opening[0].length) : "";
  const closing = /^---[ \t]*(?:\r?\n|$)/m.exec(content);
  if (!closing) throw new Error(`${file}: frontmatter YAML ausente ou incompleto.`);
  const document = parseDocument(content.slice(0, closing.index), { schema: "core", merge: true });
  const [problem] = [...document.errors, ...document.warnings];
  if (problem) throw new Error(`${file}: ${problem.message}`);
  const data = parsed(entrySchema, document.toJS(), file);
  const body = content.slice(closing.index + closing[0].length).replace(/\r\n/g, "\n").replace(/^\n+|\n+$/g, "");
  if (data.status === "published" && !body.trim()) throw new Error(`${file}: verbete publicado sem texto.`);
  return { file, data, body };
}

function duplicates(values) {
  const visited = new Set();
  const repeated = new Set();
  for (const value of values) {
    if (visited.has(value)) repeated.add(value);
    visited.add(value);
  }
  return repeated;
}

function aliasKey(value) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR").replace(/\s+/g, " ");
}

function safeMarkdownUrl(value) {
  if (/[\s\\\u0000-\u001f\u007f]/u.test(value)) return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return webUrl.safeParse(value).success;
  if (value.startsWith("/")) return false;
  const local = new URL(value, "https://wiki.invalid/base/wiki/verbete/");
  return local.origin === "https://wiki.invalid" && local.pathname.startsWith("/base/");
}

export function articleIssues(records, catalog) {
  const issues = [];
  const ids = new Set(records.map(({ data }) => data.id));
  const slugs = new Set(records.map(({ data }) => data.slug));
  const redirects = new Set();
  const sources = new Set(catalog.entries.map(({ canonical_url }) => canonical_url));
  for (const id of duplicates(records.map(({ data }) => data.id))) issues.push(`ID de verbete duplicado: ${id}`);
  for (const slug of duplicates(records.map(({ data }) => data.slug))) issues.push(`Slug de verbete duplicado: ${slug}`);

  for (const { file, data, body } of records) {
    const issue = (message) => issues.push(`${file}: ${message}`);
    for (const key of ["aliases", "portals", "related_ids", "source_refs", "blog_refs", "media_refs"]) {
      const values = key === "aliases" ? data[key].map(aliasKey) : data[key];
      for (const value of duplicates(values)) issue(`${key} contém valor duplicado: ${value}`);
    }
    for (const id of data.related_ids) {
      if (id === data.id) issue(`related_ids contém o próprio verbete: ${id}`);
      else if (!ids.has(id)) issue(`related_ids aponta para ID inexistente: ${id}`);
    }
    for (const slug of data.legacy_redirects) {
      if (slugs.has(slug) || redirects.has(slug)) issue(`legacy_redirects colide com rota existente: ${slug}`);
      redirects.add(slug);
    }
    for (const source of data.blog_refs) {
      if (!sources.has(source)) issue(`blog_refs aponta para permalink ausente no catálogo: ${source}`);
    }

    const tree = markdownToMdast(body, { features: { gfm: true } });
    const nodes = [tree];
    for (const node of nodes) nodes.push(...(node.children ?? []));
    const definitions = new Map();
    for (const node of nodes) {
      if (node.type === "definition" && !definitions.has(node.identifier)) definitions.set(node.identifier, node.url);
    }
    for (const node of nodes) {
      const line = node.position?.start.line;
      if (node.type === "html") issue(`linha ${line} do texto: use Markdown em vez de HTML embutido.`);
      if (node.url !== undefined && !safeMarkdownUrl(node.url)) issue(`linha ${line} do texto: destino inseguro ou incompatível com o caminho-base.`);
      if (node.type === "image" || node.type === "imageReference") {
        const url = node.url ?? definitions.get(node.identifier);
        if (!node.alt?.trim() || !data.media_refs.includes(url)) issue(`linha ${line} do texto: a imagem exige texto alternativo e uma URL declarada em media_refs.`);
      }
    }
  }
  return issues;
}

export function parseSourceCatalog(input, records) {
  const catalog = parsed(sourceCatalogSchema, input, sourceCatalogPath);
  const issues = [];
  if (catalog.published_entry_count !== catalog.entries.length) issues.push("A contagem de posts publicados diverge do catálogo.");
  for (const id of duplicates(catalog.entries.map(({ blogger_id }) => blogger_id))) issues.push(`ID Blogger duplicado: ${id}`);
  for (const url of duplicates(catalog.entries.map(({ canonical_url }) => canonical_url))) issues.push(`Permalink do Blog duplicado: ${url}`);
  const linkedIdsByUrl = new Map();
  for (const { data } of records.filter(({ data }) => data.status === "published")) {
    for (const url of data.blog_refs) {
      if (!linkedIdsByUrl.has(url)) linkedIdsByUrl.set(url, []);
      linkedIdsByUrl.get(url).push(data.id);
    }
  }
  for (const source of catalog.entries) {
    const ids = (linkedIdsByUrl.get(source.canonical_url) ?? []).sort();
    const disposition = ids.length > 0 ? "article_linked" : "source_index_only";
    if (source.disposition !== disposition || (source.entry_ids && JSON.stringify([...source.entry_ids].sort()) !== JSON.stringify(ids))) {
      issues.push(`Vínculos de publicação desatualizados: ${source.canonical_url}`);
    }
    source.entry_ids = ids;
  }
  if (issues.length) throw new AggregateError(issues.map((issue) => new Error(`${sourceCatalogPath}: ${issue}`)));
  return catalog;
}

export async function listRegularFiles(root, prefix = "") {
  const entries = await readdir(path.join(root, prefix), { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const name = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...await listRegularFiles(root, name));
    else if (entry.isFile()) files.push(name);
    else throw new Error(`Arquivo especial ou link simbólico não permitido: ${name}`);
  }
  return files.sort();
}

export async function validateContent(root = projectRoot) {
  const directory = path.join(root, entryDirectory);
  const files = await listRegularFiles(directory);
  const results = await Promise.allSettled(files.map(async (file) => parseArticle(file, await readFile(path.join(directory, file), "utf8"))));
  const failures = results.filter(({ status }) => status === "rejected").map(({ reason }) => reason);
  if (failures.length) throw new AggregateError(failures);
  const entries = results.map(({ value }) => value);
  const catalog = parseSourceCatalog(JSON.parse(await readFile(path.join(root, sourceCatalogPath), "utf8")), entries);
  const issues = articleIssues(entries, catalog);
  for (const { file, data } of entries) {
    for (const mediaRef of data.media_refs) {
      const local = /^\.\.\/\.\.\/assets\/media\/([a-z0-9-]+\.svg)$/.exec(mediaRef);
      if (!local) continue;
      const mediaPath = path.join(root, "src", "assets", "media", local[1]);
      try {
        const stats = await lstat(mediaPath);
        if (!stats.isFile() || stats.isSymbolicLink()) issues.push(`${file}: mídia local não é um arquivo regular: ${mediaRef}`);
      } catch (error) {
        if (error.code === "ENOENT") issues.push(`${file}: ativo local ausente: ${mediaRef}`);
        else throw error;
      }
    }
  }
  if (issues.length) throw new AggregateError(issues.map((issue) => new Error(issue)));
  return { entries, catalog };
}

if (isDirectExecution(import.meta.url)) {
  try {
    const { entries, catalog } = await validateContent();
    const published = entries.filter(({ data }) => data.status === "published").length;
    console.log(`${entries.length} verbetes validados (${published} publicados) e ${catalog.entries.length} registros de fontes.`);
  } catch (error) {
    console.error(formatError(error));
    process.exitCode = 1;
  }
}
