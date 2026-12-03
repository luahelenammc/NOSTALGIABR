# Importação do Blog Nostalgia

O comando lê uma captura local do Atom público, confere os permalinks e prepara o índice de fontes e o manifesto público. Rode a partir da raiz do repositório, após `npm ci`. Use a data em que as fontes foram capturadas.

```sh
snapshot_dir=$(mktemp -d)
curl -fsSL 'https://nostalgia.mooon.com.br/feeds/posts/default?alt=atom&max-results=500' -o "$snapshot_dir/public.atom"
curl -fsSL 'https://nostalgia.mooon.com.br/sitemap.xml' -o "$snapshot_dir/sitemap.xml"
curl -fsSL 'https://nostalgia.mooon.com.br/sitemap-pages.xml' -o "$snapshot_dir/sitemap-pages.xml"
npm run import:blog -- --public-atom "$snapshot_dir/public.atom" \
  --sitemap "$snapshot_dir/sitemap.xml" --pages-sitemap "$snapshot_dir/sitemap-pages.xml" \
  --checked-at "$(date -u +%F)"
```

Acrescente `--takeout /caminho/fora/do/repositorio/feed.atom` para reconciliar com o Atom extraído do backup **deste blog**. O manifesto expõe totais agregados do backup e aponta diferenças apenas por permalinks já presentes no Atom público. A versão pública dos metadados prevalece. Guarde as capturas fora do repositório ao reproduzir exatamente uma rodada anterior. Com os mesmos arquivos, a mesma data e os mesmos `blog_refs`, acrescente `--check` para conferir as duas saídas sem gravar.

O importador só grava `src/data/blog-sources.json` e `data/import-manifest.json`. Títulos, créditos de autoria, etiquetas e datas vêm do Atom público. O hash identifica o conteúdo público do feed sem armazenar o texto. O vínculo com verbetes publicados usa o permalink canônico em `blog_refs`. O sitemap confere URLs publicadas e resolve permalinks concorrentes para um mesmo ID. Se o feed indicar paginação, capture os links `rel="next"` e repita `--public-atom` para cada arquivo. A importação verifica a continuidade e o total antes de atualizar o índice.

## Da importação ao verbete

O índice é uma fila de descoberta, não uma redação automática. Para cada transformação editorial, abra o permalink, leia o post pertinente integralmente, separe fatos de lembranças e referências de terceiros e registre quais passagens sustentam os detalhes escolhidos. Escreva uma síntese centrada no objeto e siga os gates de fontes, direitos e revisão da [Política editorial](../../CONTENT_POLICY.md). Um item importado não ganha status `published` sem esse trabalho. Esta etapa editorial não modifica os dados do feed nem autoriza subir o backup.
