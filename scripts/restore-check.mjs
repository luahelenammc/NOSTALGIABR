import { spawnSync } from "node:child_process";
import { constants } from "node:fs";
import { cp, lstat, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { z } from "astro/zod";
import { bundleFormat, bundleVersion, defaultBundle, sha256 } from "./export-portable.mjs";
import {
  articleIssues,
  entryDirectory,
  formatError,
  isDirectExecution,
  listRegularFiles,
  markdownPathPattern,
  parseArticle,
  parseSourceCatalog,
  projectRoot,
  sourceCatalogPath,
} from "./validate-content.mjs";

const fixedFiles = ["README.md", "entries.json", "blog-sources.json"];
const entryPrefix = "entries/";
const manifestSchema = z.strictObject({
  format: z.literal(bundleFormat),
  version: z.literal(bundleVersion),
  entries: z.number().int().nonnegative(),
  blog_sources: z.number().int().nonnegative(),
  files: z.array(z.strictObject({
    path: z.string().refine((file) => fixedFiles.includes(file) || (
      file.startsWith(entryPrefix) && markdownPathPattern.test(file.slice(entryPrefix.length))
    )),
    bytes: z.number().int().nonnegative(),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
  })),
});

export async function verifyPortable(bundle = defaultBundle) {
  if (!(await lstat(bundle)).isDirectory()) throw new Error("O pacote deve estar em uma pasta regular.");
  const files = await listRegularFiles(bundle);
  const manifest = manifestSchema.parse(JSON.parse(await readFile(path.join(bundle, "manifest.json"), "utf8")));
  const expected = [...manifest.files.map(({ path }) => path), "manifest.json"].sort();
  if (files.length !== expected.length || files.some((file, index) => file !== expected[index])) {
    throw new Error("Os arquivos do pacote divergem do manifesto.");
  }

  const bytesByFile = new Map();
  for (const file of manifest.files) {
    const contents = await readFile(path.join(bundle, file.path));
    if (contents.byteLength !== file.bytes || sha256(contents) !== file.sha256) {
      throw new Error(`Checksum inválido: ${file.path}`);
    }
    bytesByFile.set(file.path, contents);
  }
  for (const file of fixedFiles) {
    if (!bytesByFile.has(file)) throw new Error(`Arquivo obrigatório ausente: ${file}`);
  }

  const entries = files.filter((file) => file.startsWith(entryPrefix)).map((file) => (
    parseArticle(file.slice(entryPrefix.length), bytesByFile.get(file).toString("utf8"))
  ));
  if (entries.length !== manifest.entries || entries.some(({ data }) => data.status !== "published")) {
    throw new Error("O pacote deve conter exatamente os verbetes publicados declarados no manifesto.");
  }
  const jsonProjection = { version: bundleVersion, entries };
  const jsonEntries = JSON.parse(bytesByFile.get("entries.json").toString("utf8"));
  if (!isDeepStrictEqual(jsonEntries, JSON.parse(JSON.stringify(jsonProjection)))) {
    throw new Error("Os verbetes JSON divergem do Markdown.");
  }

  const catalog = parseSourceCatalog(JSON.parse(bytesByFile.get("blog-sources.json").toString("utf8")), entries);
  if (catalog.entries.length !== manifest.blog_sources) throw new Error("A contagem do catálogo diverge do manifesto.");
  const issues = articleIssues(entries, catalog);
  if (issues.length) throw new AggregateError(issues.map((issue) => new Error(issue)));
  return { manifest, bytesByFile };
}

function buildRestored(cwd) {
  const result = spawnSync(process.execPath, ["scripts/build-site.mjs", "root"], {
    cwd,
    env: { ...process.env, ASTRO_TELEMETRY_DISABLED: "1" },
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`O build falhou na cópia restaurada (${result.status ?? result.signal}).`);
}

async function restoreAndBuild(bundle) {
  const { manifest, bytesByFile } = await verifyPortable(bundle);
  const workDirectory = path.join(projectRoot, "exports");
  await mkdir(workDirectory, { recursive: true });
  const restored = await mkdtemp(path.join(workDirectory, ".restore-"));
  try {
    await cp(path.join(projectRoot, "src"), path.join(restored, "src"), {
      recursive: true,
      filter: (source) => {
        const relative = path.relative(projectRoot, source).split(path.sep).join("/");
        return relative !== entryDirectory && relative !== sourceCatalogPath;
      },
    });
    await cp(path.join(projectRoot, "public"), path.join(restored, "public"), { recursive: true });
    for (const file of ["package.json", "package-lock.json", "astro.config.mjs", "tsconfig.json", "scripts/build-site.mjs", "scripts/validate-content.mjs"]) {
      await mkdir(path.dirname(path.join(restored, file)), { recursive: true });
      await cp(path.join(projectRoot, file), path.join(restored, file));
    }
    await mkdir(path.join(restored, entryDirectory), { recursive: true });
    for (const [file, bytes] of bytesByFile) {
      if (!file.startsWith(entryPrefix)) continue;
      const destination = path.join(restored, entryDirectory, file.slice(entryPrefix.length));
      await mkdir(path.dirname(destination), { recursive: true });
      await writeFile(destination, bytes, { flag: "wx" });
    }
    await writeFile(path.join(restored, sourceCatalogPath), bytesByFile.get("blog-sources.json"), { flag: "wx" });
    const dependencies = path.join(projectRoot, "node_modules");
    const caches = new Set([".astro", ".cache", ".vite", ".vite-temp"].map((name) => path.join(dependencies, name)));
    await cp(dependencies, path.join(restored, "node_modules"), {
      recursive: true,
      verbatimSymlinks: true,
      mode: constants.COPYFILE_FICLONE,
      filter: (source) => !caches.has(source),
    });
    buildRestored(restored);
    return manifest;
  } finally {
    await rm(restored, { recursive: true, force: true });
  }
}

if (isDirectExecution(import.meta.url)) {
  const bundle = process.argv[2] ? path.resolve(process.argv[2]) : defaultBundle;
  try {
    const manifest = await restoreAndBuild(bundle);
    console.log(`Restauração offline validada com build e Pagefind em cópia limpa (${manifest.entries} verbetes, ${manifest.blog_sources} fontes).`);
  } catch (error) {
    console.error(formatError(error));
    process.exitCode = 1;
  }
}
