import { access, lstat, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "astro";
import { close, createIndex } from "pagefind";
import { formatError, projectRoot, validateContent } from "./validate-content.mjs";

const bases = { local: process.env.ASTRO_BASE || "/", project: "/NOSTALGIABR", root: "/" };
const mode = process.argv[2] ?? "local";

async function buildSite() {
  if (!Object.hasOwn(bases, mode)) throw new Error("Use um modo de build: local, project ou root.");
  const base = bases[mode];
  if (base !== "/" && !/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\/?$/.test(base)) {
    throw new Error("ASTRO_BASE deve ser um caminho absoluto sem domínio, como /NOSTALGIABR.");
  }
  const { entries } = await validateContent();
  const published = entries.filter(({ data }) => data.status === "published");
  const dist = path.join(projectRoot, "dist");
  process.env.ASTRO_TELEMETRY_DISABLED ??= "1";
  await build({ root: pathToFileURL(projectRoot), base, outDir: dist });
  for (const { data } of entries.filter(({ data }) => data.status !== "published")) {
    const page = await lstat(path.join(dist, "wiki", data.slug)).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
    if (page) throw new Error(`O build gerou uma rota pública para um verbete em ${data.status}: ${data.slug}`);
  }

  try {
    const { index, errors } = await createIndex({ forceLanguage: "pt" });
    if (!index || errors.length) throw new Error(`Pagefind: ${errors.join("\n") || "índice indisponível"}`);
    for (const { data } of published) {
      const sourcePath = `wiki/${data.slug}/index.html`;
      const content = await readFile(path.join(dist, sourcePath), "utf8");
      const result = await index.addHTMLFile({ sourcePath, content });
      if (result.errors.length || !result.file.uniqueWords) {
        throw new Error(`Pagefind: ${sourcePath}: ${result.errors.join("\n") || "nenhuma palavra indexada"}`);
      }
    }
    const outputPath = path.join(dist, "pagefind");
    const result = await index.writeFiles({ outputPath });
    if (result.errors.length) throw new Error(`Pagefind: ${result.errors.join("\n")}`);
    await access(path.join(outputPath, "pagefind.js"));
    console.log(`Pagefind: ${published.length} verbetes indexados, base ${base}.`);
  } finally {
    await close();
  }
}

try {
  await buildSite();
} catch (error) {
  console.error(formatError(error));
  process.exitCode = 1;
}
