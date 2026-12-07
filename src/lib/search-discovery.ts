export interface SitemapPage {
  path: string;
  lastmod?: string;
}

export interface SitemapUrl {
  loc: string;
  lastmod?: string;
}

export function editorialSitemapPages(portalIds: string[], entries: { slug: string; updated: string }[]): SitemapPage[] {
  return [
    ...["", "wiki/", "portais/", "fontes/", "sobre/"].map((path) => ({ path })),
    ...portalIds.map((id) => ({ path: `portais/${id}/` })),
    ...entries.map(({ slug, updated }) => ({ path: `wiki/${slug}/`, lastmod: updated })),
  ];
}

const escapeXml = (value: string) => value
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&apos;");

export function renderSitemapXml(urls: SitemapUrl[]): string {
  const items = urls.map(({ loc, lastmod }) => {
    const date = lastmod ? `<lastmod>${escapeXml(lastmod)}</lastmod>` : "";
    return `<url><loc>${escapeXml(loc)}</loc>${date}</url>`;
  }).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</urlset>\n`;
}
