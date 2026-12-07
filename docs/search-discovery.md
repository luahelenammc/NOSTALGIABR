# Descoberta e indexação

A wiki publica HTML estático em `https://wiki.mooon.com.br/`. As páginas indexáveis usam URLs canônicas, títulos e descrições específicos quando há resumo editorial disponível. Cada verbete publicado inclui autoria, resumo, data de revisão, fontes e uma rota de histórico público.

## Configuração publicada pelo repositório

- `/robots.txt` permite a leitura do site e aponta para `/sitemap.xml`. As páginas com `noindex` continuam acessíveis aos rastreadores para que eles possam ler a diretiva.
- `/sitemap.xml` lista a página inicial, índices editoriais, portais e verbetes publicados. Não inclui busca, sorteio, contribuição, erro 404 nem aliases antigos. Verbetes usam a data `updated` mantida no conteúdo como `lastmod`.
- Busca, sorteio, contribuição, páginas antigas de redirecionamento e 404 usam `noindex`. As páginas editoriais principais e portais mantêm canonical próprio e podem ser descobertos por links HTML comuns.
- Os verbetes emitem JSON-LD `Article` e `BreadcrumbList` com valores visíveis na página: título, resumo, autoria registrada, URL canônica, imagem de capa existente e data de revisão. Não emitimos uma data original de publicação porque esse dado não está registrado para os verbetes.
- Metadados Open Graph usam título, descrição, canonical e, quando o verbete tem capa, essa imagem pública. Nenhum dado biográfico ou credencial foi acrescentado à autoria.

Os metadados estruturados ajudam mecanismos a interpretar uma página; não atestam precisão, independência ou autoridade. A política editorial, a atribuição das afirmações, as referências públicas e a indicação de lacunas continuam sendo a base de rastreabilidade. Consulte [Política Editorial](../CONTENT_POLICY.md) e [Aviso de Direitos](../NOTICE.md).

## Etapas manuais para a titular do site

Estas etapas exigem acesso à conta e não são executadas pelo build ou por este repositório:

1. Verifique `https://wiki.mooon.com.br/robots.txt` e `https://wiki.mooon.com.br/sitemap.xml` depois do deploy.
2. Se ainda não estiver configurada, verifique a propriedade do domínio no Google Search Console ou cadastre uma propriedade de prefixo URL para `https://wiki.mooon.com.br/`. Envie o sitemap pelo relatório **Sitemaps**.
3. Use **Inspeção de URL** em algumas páginas representativas: início, índice, um portal e verbetes. Confira canonical selecionada, acesso do rastreador, renderização e motivos de exclusão. Peça novo rastreamento apenas para páginas que você administra e alterou.
4. Verifique o site no Bing Webmaster Tools e envie o mesmo sitemap. Consulte os relatórios de rastreamento e indexação após o processamento.
5. Para novas publicações, mantenha links internos a partir do índice/portal, atualize o sitemap pelo deploy e confira o estado nas ferramentas. Não crie páginas ou links apenas para inflar palavras-chave ou sinais de autoridade.

O envio do sitemap e os pedidos de rastreamento são sugestões, não garantias de rastreamento, indexação ou posição. Nenhuma conta de webmaster, propriedade, DNS ou solicitação externa foi alterada pelo projeto.

## Referências oficiais

- [Google: sitemaps](https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview) e [criação e envio de sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)
- [Google: controlar indexação com `noindex`](https://developers.google.com/search/docs/crawling-indexing/block-indexing) e [guia de `robots.txt`](https://developers.google.com/search/docs/crawling-indexing/robots/intro)
- [Google: dados estruturados de artigos](https://developers.google.com/search/docs/appearance/structured-data/article) e [conteúdo útil e confiável](https://developers.google.com/search/docs/fundamentals/creating-helpful-content)
- [Bing Webmaster Tools: diretrizes](https://www.bing.com/webmasters/help/webmaster-guidelines-30fba23a) e [sitemaps](https://www.bing.com/webmasters/help/sitemaps-3b5cf6ed)
