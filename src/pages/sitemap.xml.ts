import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { portals } from "../data/portals";
import { absolutePath } from "../lib/paths";
import { editorialSitemapPages, renderSitemapXml } from "../lib/search-discovery";

export const GET: APIRoute = async ({ site }) => {
  if (!site) throw new Error("Defina a origem pública do site para gerar o sitemap.");
  const entries = await getCollection("entries", ({ data }) => data.status === "published");
  const urls = editorialSitemapPages(portals.map(({ id }) => id), entries.map(({ data }) => ({ slug: data.slug, updated: data.updated })))
    .map(({ path, lastmod }) => lastmod
      ? { loc: absolutePath(path, site), lastmod }
      : { loc: absolutePath(path, site) });
  const xml = renderSitemapXml(urls);
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
