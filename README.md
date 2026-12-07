# NOSTALGIABR

Enciclopédia afetivo-documental da memória material, midiática, digital e cotidiana do Brasil dos anos 1990, 2000 e início dos 2010. Os verbetes descrevem como obras, objetos, lugares e práticas circularam no país, com fontes públicas e lacunas identificadas.

O [Blog Nostalgia](https://nostalgia.mooon.com.br/) reúne a escrita autoral de Lua Helena. O índice de fontes deste repositório guarda os permalinks dos textos e indica seu vínculo com a enciclopédia.

## Rodar localmente

Com Node.js 24 e npm, instale as dependências do lockfile e inicie o Astro. O terminal informa o endereço local.

```sh
npm ci
npm run dev
```

Para conferir a versão estática com o índice de busca:

```sh
npm run build
npm run preview
```

## Conteúdo e colaboração

- Os verbetes em Markdown ficam em [`src/content/entries/`](src/content/entries/). O [esquema de conteúdo](src/lib/entry-schema.ts) define os campos e os estados editoriais. O site público usa os verbetes com estado `published`.
- O [índice do Blog Nostalgia](src/data/blog-sources.json) registra os textos e seus endereços canônicos. Veja a [política editorial](CONTENT_POLICY.md) para os critérios de documentação, publicação e uso de mídia.
- O [guia de descoberta e indexação](docs/search-discovery.md) documenta sitemap, `robots.txt`, metadados e as etapas que dependem de contas de webmaster.
- Para sugerir uma correção ou tema, use o [guia de contribuição](CONTRIBUTING.md). O [aviso de direitos e créditos](NOTICE.md) explica a situação do código, do conteúdo e das referências externas.

Para atualizar o índice com uma nova captura do Atom público, siga o [guia de importação](scripts/import-blog/README.md). A ajuda do comando está em `npm run import:blog -- --help`.

## Verificação e portabilidade

| Comando | Resultado |
| --- | --- |
| `npm run check` | Verifica tipos e valida o conteúdo. |
| `npm test` | Executa os testes do repositório. |
| `npm run build:root` | Gera o site estático em `dist/` para servir na raiz de um host. |
| `npm run build:project` | Gera o site estático em `dist/` para servir em `/NOSTALGIABR/`. |
| `npm run export` | Cria o pacote portátil de conteúdo público em `exports/portable/`. |
| `npm run restore:check` | Confere os checksums e testa a restauração em uma cópia temporária, incluindo o build e a busca. Execute após `npm run export`. |

Os builds geram o índice de busca Pagefind. Os dois destinos escrevem em `dist/`, portanto execute por último o build correspondente ao local onde o resultado será servido. Para inspecionar localmente o build com subdiretório, execute `ASTRO_BASE=/NOSTALGIABR npm run preview` depois de `npm run build:project`. Ao gerar um build para outro host, defina `ASTRO_SITE` com a origem de publicação para que as URLs canônicas, o RSS e o sitemap apontem para o endereço certo.

Para conferir um pacote guardado em outro diretório, use `npm run restore:check -- /caminho/do/pacote`. A restauração usa o cache de dependências preenchido pelo `npm ci` inicial.

## Publicação

Para o primeiro deploy, ative **GitHub Actions** em **Settings → Pages → Build and deployment → Source** com uma conta que possa gerenciar o Pages. [Configuração do GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

Com o workflow na branch `main`, abra **Actions → Publicar no GitHub Pages → Run workflow**, selecione `main` e execute. O GitHub informa o endereço no ambiente **github-pages** depois da publicação. Os pushes seguintes para `main` publicam automaticamente. [Workflow de publicação](.github/workflows/pages.yml).

O workflow [Verificar alterações](.github/workflows/ci.yml) roda em pull requests para `main`. O workflow de publicação repete as verificações no commit que será publicado e envia apenas o diretório `dist/`.
