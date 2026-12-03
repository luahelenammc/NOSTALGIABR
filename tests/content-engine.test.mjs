import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { parseFrontmatter } from "astro/markdown";
import { exportPortable, sha256 } from "../scripts/export-portable.mjs";
import { verifyPortable } from "../scripts/restore-check.mjs";
import { articleIssues, formatError, parseArticle, projectRoot, validateContent } from "../scripts/validate-content.mjs";
import { entrySchema } from "../src/lib/entry-schema.ts";

const sourceUrl = "https://nostalgia.mooon.com.br/2024/01/fita.html";
const catalog = {
  retrieved_at: "2026-12-03",
  source_url: "https://nostalgia.mooon.com.br/feeds/posts/default?alt=atom",
  feed_updated_at: "2026-12-03T08:00:00-03:00",
  published_entry_count: 1,
  entries: [{
    blogger_id: "tag:blogger.com,1999:blog-123.post-456",
    title: "Uma fita",
    published_at: "2024-01-01T12:00:00-03:00",
    updated_at: "2024-01-01T12:00:00-03:00",
    canonical_url: sourceUrl,
    disposition: "article_linked",
    reason: "O verbete remete ao texto original.",
    entry_ids: ["fita"],
  }],
};

function sample(fields = "", body = "Texto publicado sobre uma fita VHS.") {
  return `---
id: fita
slug: uma-fita
title: "Nostalgia: uma fita"
summary: Um exemplo de verbete publicado para os testes da enciclopédia.
type: object
categories: [arquivo]
portals: [vida-material]
brazil_scope: Uma amostra sobre a circulação de fitas de vídeo no Brasil.
status: published
updated: 2024-02-29
source_refs: ["https://example.org/documento"]
${fields}---

${body}
`;
}

async function fixture(t) {
  const tempParent = path.join(projectRoot, "exports");
  await mkdir(tempParent, { recursive: true });
  const root = await mkdtemp(path.join(tempParent, ".test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "src/content/entries/archive"), { recursive: true });
  await mkdir(path.join(root, "src/data"), { recursive: true });
  await writeFile(path.join(root, "src/content/entries/archive/fita.md"), sample(`blog_refs: [${JSON.stringify(sourceUrl)}]\nrelated_ids: [rascunho]\n`));
  const draft = sample("", "Anotação de trabalho privada.")
    .replace("id: fita", "id: rascunho")
    .replace("slug: uma-fita", "slug: rascunho")
    .replace("status: published", "status: draft");
  await writeFile(path.join(root, "src/content/entries/rascunho.md"), draft);
  await writeFile(path.join(root, "src/data/blog-sources.json"), JSON.stringify(catalog));
  return { root, destination: path.join(root, "portable") };
}

test("Astro e o validador normalizam as duas sintaxes de data YAML", () => {
  const plain = sample();
  const quoted = plain.replace("2024-02-29", '"2024-02-29"');
  assert.equal(entrySchema.parse(parseFrontmatter(plain).frontmatter).updated, "2024-02-29");
  assert.equal(entrySchema.parse(parseFrontmatter(quoted).frontmatter).updated, "2024-02-29");
  assert.deepEqual(parseArticle("fita.md", plain), parseArticle("fita.md", quoted));
  for (const input of ["2024-02-30", "2024-02-29T00:00:00Z"]) {
    assert.throws(() => parseArticle("fita.md", plain.replace("2024-02-29", input)), (error) => formatError(error).includes("updated"));
  }
});

test("valida campos e detecta colisões, aliases repetidos e relações sem destino", () => {
  assert.throws(() => parseArticle("../fita.md", sample()), /Caminho de verbete/);
  assert.throws(() => parseArticle("fita.md", sample("period_start: 2004\nperiod_end: 2002\n")), (error) => formatError(error).includes("period_end"));
  const a = parseArticle("fita.md", sample("aliases: [Fíta, fita]\nlegacy_redirects: [outra-fita]\nrelated_ids: [sem-destino]\n"));
  const b = parseArticle("outra.md", sample().replace("slug: uma-fita", "slug: outra-fita"));
  const issues = articleIssues([a, b], catalog).join("\n");
  for (const expected of ["ID de verbete duplicado", "aliases contém valor duplicado", "legacy_redirects colide", "ID inexistente"]) {
    assert.ok(issues.includes(expected), issues);
  }
});

test("permite exemplos em código e rejeita HTML, imagens sem proveniência e links inseguros", () => {
  const text = "`<b>exemplo</b>`\n\n<a>HTML bruto</a>\n\n[link](javascript&#58;alert)\n\n[wiki](/wiki/)\n\n![Fita](https://example.org/fita.jpg)\n\n[Entrada](../outra-fita/)";
  const a = parseArticle("fita.md", sample("", text));
  const issues = articleIssues([a], catalog);
  assert.equal(issues.length, 5);
  assert.equal(issues.filter((issue) => issue.includes("HTML embutido")).length, 2);
  assert.equal(issues.filter((issue) => issue.includes("destino inseguro")).length, 2);
  assert.ok(issues.some((issue) => issue.includes("media_refs")));
});

test("mantém vínculos verificáveis com o catálogo Blogger", async (t) => {
  const { root } = await fixture(t);
  const { entries } = await validateContent(root);
  assert.equal(entries.length, 2);
  const stale = { ...catalog, entries: [{ ...catalog.entries[0], entry_ids: ["rascunho"] }] };
  await writeFile(path.join(root, "src/data/blog-sources.json"), JSON.stringify(stale));
  await assert.rejects(validateContent(root), (error) => formatError(error).includes("desatualizados"));
});

test("exporta somente publicados e preserva os mesmos bytes em execuções repetidas", async (t) => {
  const options = await fixture(t);
  const manifest = await exportPortable(options);
  const original = await verifyPortable(options.destination);
  assert.equal(manifest.entries, 1);
  const data = JSON.parse(original.bytesByFile.get("entries.json")).entries[0];
  assert.deepEqual(data.data.related_ids, []);
  assert.equal(data.file, "archive/fita.md");
  assert.ok(!JSON.stringify(data).includes("Anotação de trabalho privada"));
  assert.deepEqual(await exportPortable(options), manifest);
  const repeated = await verifyPortable(options.destination);
  assert.deepEqual(repeated.bytesByFile, original.bytesByFile);
  await writeFile(path.join(options.destination, "notas.md"), "Arquivo inesperado");
  await assert.rejects(exportPortable(options), /arquivos fora da exportação/);
  assert.equal(await readFile(path.join(options.destination, "notas.md"), "utf8"), "Arquivo inesperado");
});

test("restauração rejeita alteração de bytes, divergência JSON e caminho fora da pasta", async (t) => {
  const options = await fixture(t);
  const manifest = await exportPortable(options);
  const json = path.join(options.destination, "entries.json");
  const manifestPath = path.join(options.destination, "manifest.json");
  const data = JSON.parse(await readFile(json, "utf8"));
  data.entries[0].data.title = "Título substituído";
  const changed = JSON.stringify(data);
  await writeFile(json, changed);
  await assert.rejects(verifyPortable(options.destination), /Checksum inválido: entries\.json/);
  const jsonEntry = manifest.files.find(({ path }) => path === "entries.json");
  jsonEntry.bytes = Buffer.byteLength(changed);
  jsonEntry.sha256 = sha256(changed);
  await writeFile(manifestPath, JSON.stringify(manifest));
  await assert.rejects(verifyPortable(options.destination), /JSON divergem do Markdown/);
  jsonEntry.path = "entries/../../unsafe.md";
  await writeFile(manifestPath, JSON.stringify(manifest));
  await assert.rejects(verifyPortable(options.destination));
});

test("restauração rejeita links simbólicos dentro do pacote", { skip: process.platform === "win32" }, async (t) => {
  const options = await fixture(t);
  await exportPortable(options);
  await symlink(path.join(options.destination, "README.md"), path.join(options.destination, "link.md"));
  await assert.rejects(verifyPortable(options.destination), /link simbólico/);
});
