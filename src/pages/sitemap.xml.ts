import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { portals } from "../data/portals";
import { absolutePath } from "../lib/paths";

export const GET: APIRoute = async ({ site }) => {
  const entries = await getCollection("entries", ({ data }) => data.status === "published");
  const paths = [
    "", "wiki/", "portais/", "fontes/", "busca/", "aleatorio/", "sobre/", "contribuir/",
    ...portals.map(({ id }) => `portais/${id}/`),
    ...entries.map(({ data }) => `wiki/${data.slug}/`),
  ];
  const urls = paths.map((path) => `<url><loc>${absolutePath(path, site)}</loc></url>`).join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
