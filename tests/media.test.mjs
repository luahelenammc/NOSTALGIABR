import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { projectRoot, validateContent } from "../scripts/validate-content.mjs";

test("todos os verbetes publicados têm um diagrama local com fonte e direitos registrados", async () => {
  const register = JSON.parse(await readFile(path.join(projectRoot, "src/data/reference-diagrams.json"), "utf8"));
  const { entries } = await validateContent();
  const published = entries.filter(({ data }) => data.status === "published");
  const bySlug = new Map(published.map((entry) => [entry.data.slug, entry]));

  assert.equal(register.assets.length, published.length);
  assert.match(register.credit, /diagramas vetoriais originais produzidos/i);
  assert.match(register.visual_sources, /nenhuma imagem externa foi reutilizada/i);
  assert.match(register.reuse_license, /nenhuma licença ampla de reutilização é concedida/i);

  for (const asset of register.assets) {
    const entry = bySlug.get(asset.slug);
    assert.ok(entry, `verbete publicado ausente no registro: ${asset.slug}`);
    const mediaRef = `../../assets/media/${asset.slug}.svg`;
    assert.deepEqual(entry.data.media_refs, [mediaRef], `${asset.slug}: referência local`);
    assert.ok(entry.body.includes(`![${asset.alt}](${mediaRef})`), `${asset.slug}: imagem e alt`);
    assert.ok(entry.body.includes("Ilustração editorial original"), `${asset.slug}: legenda editorial`);
    assert.ok(asset.sources.length > 0, `${asset.slug}: fonte factual`);
    const bibliography = entry.body.split("## Fontes")[1] ?? "";

    for (const source of asset.sources) {
      assert.ok(entry.data.source_refs.includes(source.url) || entry.data.blog_refs.includes(source.url),
        `${asset.slug}: fonte da figura não consta no verbete (${source.url})`);
      assert.ok(bibliography.includes(source.url), `${asset.slug}: fonte da figura ausente da bibliografia (${source.url})`);
    }

    const svg = await readFile(path.join(projectRoot, "src/assets/media", `${asset.slug}.svg`), "utf8");
    assert.match(svg, /<svg\b/);
    assert.match(svg, new RegExp(`<desc id="${asset.slug}-desc">`));
    assert.doesNotMatch(svg, /<image\b|\bhref=["']https?:/i, `${asset.slug}: não usar mídia externa ou hotlink`);
  }
});
