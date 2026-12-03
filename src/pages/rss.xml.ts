import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { absolutePath } from "../lib/paths";

const escapeXml = (value: string) => value
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&apos;");

export const GET: APIRoute = async ({ site }) => {
  const entries = (await getCollection("entries", ({ data }) => data.status === "published"))
    .sort((a, b) => b.data.updated.localeCompare(a.data.updated));
  const items = entries.map(({ data }) => {
    const url = escapeXml(absolutePath(`wiki/${data.slug}/`, site));
    const updated = new Date(`${data.updated}T00:00:00Z`).toUTCString();
    return `<item><title>${escapeXml(data.title)}</title><link>${url}</link><guid>${url}</guid><description>${escapeXml(data.summary)}</description><pubDate>${updated}</pubDate></item>`;
  }).join("\n");
  const url = escapeXml(absolutePath("", site));
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>NOSTALGIABR</title><link>${url}</link><description>Novos verbetes da enciclopédia afetivo-documental sobre memória brasileira.</description><language>pt-br</language>\n${items}\n</channel></rss>\n`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
};
