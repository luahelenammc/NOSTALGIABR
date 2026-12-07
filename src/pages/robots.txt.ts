import type { APIRoute } from "astro";
import { absolutePath } from "../lib/paths";

export const GET: APIRoute = ({ site }) => new Response(
  `User-agent: *\nAllow: /\n# Utility pages use an HTML noindex directive; keep them crawlable so crawlers can see it.\nSitemap: ${absolutePath("sitemap.xml", site)}\n`,
  { headers: { "Content-Type": "text/plain; charset=utf-8" } },
);
