import { createHash } from "node:crypto";
import { lstat, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { formatError, isDirectExecution, listRegularFiles, projectRoot, validateContent } from "./validate-content.mjs";

export const bundleFormat = "nostalgiabr-portable";
export const bundleVersion = 1;
export const defaultBundle = path.join(projectRoot, "exports/portable");

export function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function json(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function markdown({ data, body }) {
  const frontmatter = Object.entries(data).filter(([, value]) => value !== undefined)
    .map(([field, value]) => `${field}: ${JSON.stringify(value)}`).join("\n");
  return `---\n${frontmatter}\n---\n\n${body}\n`;
}

const instructions = `# Exportação portável NOSTALGIABR

- \`entries/\` contém Markdown com metadados em YAML.
- \`entries.json\` contém os mesmos verbetes em JSON, incluindo o texto Markdown.
- \`blog-sources.json\` conserva os metadados públicos, os permalinks originais e os vínculos com verbetes publicados.
- \`manifest.json\` identifica a versão do formato e os hashes SHA-256 dos arquivos do pacote.

Após instalar as dependências do projeto com \`npm ci\`, verifique a exportação com \`npm run restore:check -- /caminho/do/pacote\`.
O comando verifica o manifesto e refaz o build e a indexação em uma cópia temporária com os verbetes exportados e as dependências já instaladas.
Para migrar para outro sistema, importe os arquivos Markdown de \`entries/\` ou leia \`entries.json\` e preserve os IDs, os slugs e o catálogo de fontes.
`;

export async function exportPortable({ root = projectRoot, destination = defaultBundle } = {}) {
  const { entries, catalog } = await validateContent(root);
  const published = entries.filter(({ data }) => data.status === "published");
  const publishedIds = new Set(published.map(({ data }) => data.id));
  const records = published.map(({ file, data, body }) => ({
    file,
    data: { ...data, related_ids: data.related_ids.filter((id) => publishedIds.has(id)) },
    body,
  }));
  const assets = new Map([
    ["README.md", instructions],
    ["entries.json", json({ version: bundleVersion, entries: records })],
    ["blog-sources.json", json(catalog)],
    ...records.map((entry) => [`entries/${entry.file}`, markdown(entry)]),
  ]);
  const manifest = {
    format: bundleFormat,
    version: bundleVersion,
    entries: records.length,
    blog_sources: catalog.entries.length,
    files: [...assets.keys()].sort().map((file) => ({
      path: file,
      bytes: Buffer.byteLength(assets.get(file)),
      sha256: sha256(assets.get(file)),
    })),
  };

  await mkdir(path.dirname(destination), { recursive: true });
  const lock = `${destination}.lock`;
  await mkdir(lock);
  try {
    const staging = await mkdtemp(path.join(path.dirname(destination), ".portable-"));
    const next = path.join(staging, "next");
    const previous = path.join(staging, "previous");
    let movedPrevious = false;
    let cleanupStaging = true;
    try {
      await mkdir(path.join(next, "entries"), { recursive: true });
      for (const [file, value] of [...assets, ["manifest.json", json(manifest)]]) {
        const target = path.join(next, file);
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, value, { flag: "wx" });
      }
      const existing = await lstat(destination).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      });
      if (existing) {
        if (!existing.isDirectory()) throw new Error(`O destino precisa ser uma pasta de exportação: ${destination}`);
        const oldFiles = await listRegularFiles(destination);
        const oldManifest = JSON.parse(await readFile(path.join(destination, "manifest.json"), "utf8"));
        if (oldManifest.format !== bundleFormat || oldManifest.version !== bundleVersion) {
          throw new Error(`A pasta de destino não contém uma exportação compatível: ${destination}`);
        }
        const expected = ["manifest.json", ...oldManifest.files.map(({ path }) => path)].sort();
        if (oldFiles.length !== expected.length || oldFiles.some((file, index) => file !== expected[index])) {
          throw new Error(`A pasta de destino contém arquivos fora da exportação: ${destination}`);
        }
        await rename(destination, previous);
        movedPrevious = true;
      }
      await rename(next, destination);
    } catch (error) {
      if (movedPrevious) {
        try {
          await rename(previous, destination);
        } catch (restoreError) {
          cleanupStaging = false;
          throw new AggregateError([error, restoreError, new Error(`A exportação anterior está em ${previous}`)]);
        }
      }
      throw error;
    } finally {
      if (cleanupStaging) await rm(staging, { recursive: true, force: true });
    }
  } finally {
    await rm(lock, { recursive: true });
  }

  return manifest;
}

if (isDirectExecution(import.meta.url)) {
  const destination = process.argv[2] ? path.resolve(process.argv[2]) : defaultBundle;
  try {
    const manifest = await exportPortable({ destination });
    console.log(`Exportação concluída em ${destination}: ${manifest.entries} verbetes publicados, ${manifest.blog_sources} fontes.`);
  } catch (error) {
    console.error(formatError(error));
    process.exitCode = 1;
  }
}
