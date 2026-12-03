import type { APIRoute } from "astro";
import { absolutePath } from "../lib/paths";

export const GET: APIRoute = ({ site }) => new Response(
  `User-agent: *\nAllow: /\nSitemap: ${absolutePath("sitemap.xml", site)}\n`,
  { headers: { "Content-Type": "text/plain; charset=utf-8" } },
);
