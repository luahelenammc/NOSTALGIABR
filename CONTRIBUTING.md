# Como contribuir

Sugestões editoriais começam nas Issues. A revisão acontece no repositório e cada alteração publicada fica registrada no histórico do Git.

- [Corrigir um verbete](https://github.com/luahelenammc/NOSTALGIABR/issues/new?template=correcao.yml). Informe a página, o trecho e o que precisa mudar. Inclua uma fonte pública e diga o que ela permite conferir.
- [Propor um verbete](https://github.com/luahelenammc/NOSTALGIABR/issues/new?template=novo-verbete.yml). Descreva a relação do tema com o Brasil e indique fontes ou pistas documentais. Identifique lembranças pessoais como relatos.

Links e referências identificáveis bastam para abrir a conversa. Consulte a [política editorial](CONTENT_POLICY.md) para escolher fontes e saber como relatar lacunas. As Issues e os pull requests são públicos. Mantenha nomes e contatos particulares, mensagens privadas e materiais inéditos fora desses espaços.

## Alterações no repositório

Para mudanças técnicas, use um pull request para `main` e explique como conferir o resultado. Para alterações em verbetes, vincule a issue discutida, mantenha o `id` estável e aponte as fontes que sustentam as mudanças. Use o [esquema de conteúdo](src/lib/entry-schema.ts) e o [modelo de pull request](.github/pull_request_template.md).

Depois de `npm ci`, rode `npm run check` e `npm test`. Se mexer em rotas, links ou na busca, confira `npm run build:root` e `npm run build:project`. Os dois builds gravam em `dist/`.

Uma sugestão pública pode orientar uma correção ou uma nova pesquisa. A incorporação de texto ou mídia de terceiros exige verificação dos direitos e das condições de uso antes de entrar no acervo. [Aviso de direitos e créditos](NOTICE.md).
