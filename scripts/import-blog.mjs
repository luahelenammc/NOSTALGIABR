import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { reconcileBlog } from './import-blog/reconcile.mjs';

const usage = `Uso: npm run import:blog -- --public-atom ARQUIVO --checked-at AAAA-MM-DD
  [--public-atom OUTRA_PÁGINA] [--sitemap ARQUIVO] [--pages-sitemap ARQUIVO] [--takeout ARQUIVO] [--check]

O Atom público completo fornece os metadados que entram no índice.
Os arquivos opcionais permitem conferir o inventário. --check verifica os JSONs sem gravar.`;

function fromRoot(path) {
  return fileURLToPath(new URL(path, import.meta.url));
}

async function writeJsonOutputs(outputs) {
  const staged = outputs.map(([path, value]) => [path, `${path}.${randomUUID()}.tmp`, value]);
  try {
    for (const [, temporaryPath, value] of staged) await writeFile(temporaryPath, value, { flag: 'wx' });
    for (const [path, temporaryPath] of staged) await rename(temporaryPath, path);
  } finally {
    await Promise.all(staged.map(([, temporaryPath]) => rm(temporaryPath, { force: true })));
  }
}

try {
  const { values } = parseArgs({ options: {
    'public-atom': { type: 'string', multiple: true },
    'checked-at': { type: 'string' },
    sitemap: { type: 'string' },
    'pages-sitemap': { type: 'string' },
    takeout: { type: 'string' },
    check: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  } });

  if (values.help) {
    console.log(usage);
  } else {
    const checkedAt = values['checked-at'];
    const captured = new Date(`${checkedAt}T00:00:00.000Z`);
    if (!values['public-atom'] || !/^\d{4}-\d{2}-\d{2}$/.test(checkedAt) ||
        !Number.isFinite(captured.valueOf()) || captured.toISOString().slice(0, 10) !== checkedAt) throw new Error(usage);

    const { catalog, manifest } = await reconcileBlog({
      publicAtom: values['public-atom'],
      takeout: values.takeout,
      sitemap: values.sitemap,
      pagesSitemap: values['pages-sitemap'],
      checkedAt,
      entriesDirectory: fromRoot('../src/content/entries/'),
    });
    const outputs = [
      [fromRoot('../src/data/blog-sources.json'), JSON.stringify(catalog, null, 2) + '\n'],
      [fromRoot('../data/import-manifest.json'), JSON.stringify(manifest, null, 2) + '\n'],
    ];
    if (values.check) {
      for (const [path, expected] of outputs) {
        const existing = await readFile(path, 'utf8');
        if (existing !== expected) throw new Error(`A importação está desatualizada em ${path}.`);
      }
    } else {
      await writeJsonOutputs(outputs);
    }
    console.log(JSON.stringify({ ...manifest.totals, editorial_refs: manifest.editorial_refs }, null, 2));
  }
} catch (error) {
  const message = error.code === 'ENOENT' ? 'Arquivo de entrada ou saída não encontrado.' : error.message;
  console.error(message);
  process.exitCode = 1;
}
