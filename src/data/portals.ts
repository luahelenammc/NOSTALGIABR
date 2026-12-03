export const portals = [
  {
    id: "internet",
    title: "Internet Brasileira Antiga",
    short: "Salas de bate-papo, mensageiros, comunidades e mundos que deram forma à vida online no Brasil.",
    description: "A internet brasileira como experiência cotidiana: conexões, plataformas, comunidades e lugares digitais que as pessoas frequentavam.",
    tone: "plum",
  },
  {
    id: "games",
    title: "Games & PCs no Brasil",
    short: "Jogos, computadores, lojas, revistas e jeitos brasileiros de jogar.",
    description: "Jogos digitais vistos pela circulação, localização, acesso e memória de quem jogou no Brasil.",
    tone: "rust",
  },
  {
    id: "tv",
    title: "TV, Blocos e Canais",
    short: "Programas, faixas de programação, canais e hábitos de assistir.",
    description: "Televisão e audiovisual em suas formas de circulação e recepção brasileiras.",
    tone: "blue",
  },
  {
    id: "brinquedos",
    title: "Brinquedos, Brindes e Promoções",
    short: "Objetos de consumo, coleções e campanhas que entraram na brincadeira.",
    description: "Brinquedos, brindes e promoções documentados como objetos de época e práticas de consumo no Brasil.",
    tone: "rose",
  },
  {
    id: "vida-material",
    title: "Vida Material da Época",
    short: "A casa, a escola e os objetos que acompanhavam a vida diária.",
    description: "Tecnologias, objetos e ambientes cotidianos que ajudam a reconstituir como se vivia e consumia no Brasil.",
    tone: "olive",
  },
  {
    id: "vestigios",
    title: "Mistérios, Vestígios e Quase Lost Media",
    short: "Fragmentos, lacunas e materiais que sobreviveram de obras e experiências desaparecidas.",
    description: "Vestígios documentados de conteúdos e experiências perdidas, incompletas ou difíceis de localizar.",
    tone: "ink",
  },
] as const;

export type PortalId = (typeof portals)[number]["id"];
export const PORTAL_IDS = portals.map(({ id }) => id) as [PortalId, ...PortalId[]];
