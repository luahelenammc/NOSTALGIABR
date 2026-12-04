import { z } from "astro/zod";
import { PORTAL_IDS } from "../data/portals.ts";

const label = z.string().trim().min(1);
const identifier = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const year = z.number().int().min(1).max(9999);

export const webUrl = z.url({ protocol: /^https?$/ }).refine((value) => {
  if (!/^https?:\/\/[^\s\\]+$/i.test(value) || !URL.canParse(value)) return false;
  const url = new URL(value);
  return !url.username && !url.password;
}, "Use uma URL HTTP(S) sem credenciais.");

export const blogUrl = webUrl.refine((value) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return url.origin === "https://nostalgia.mooon.com.br" && !url.search && !url.hash &&
    /^\/\d{4}\/\d{2}\/[^/]+\.html$/.test(url.pathname);
}, "Use o permalink canônico do Blog Nostalgia.");

// O parser do Astro converte datas YAML sem aspas em Date.
const calendarDate = z.preprocess((value) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().replace(/T00:00:00\.000Z$/, "");
  }
  return value;
}, z.iso.date());

export const entrySchema = z.strictObject({
  id: identifier,
  slug: identifier,
  title: label,
  aliases: z.array(label).default([]),
  summary: z.string().trim().min(30),
  type: z.enum([
    "work",
    "franchise",
    "platform",
    "software",
    "television_program",
    "practice",
    "place",
    "event",
    "collection",
    "object",
    "brand",
  ]),
  period_start: year.optional(),
  period_end: year.optional(),
  categories: z.array(label).min(1),
  portals: z.array(z.enum(PORTAL_IDS)).min(1),
  tags: z.array(label).default([]),
  brazil_scope: z.string().trim().min(25),
  status: z.enum(["draft", "review", "published", "stub"]).default("draft"),
  updated: calendarDate,
  authors: z.array(label).min(1).default(["Lua Helena"]),
  reviewed_by: z.array(label).default([]),
  source_refs: z.array(webUrl).min(1),
  blog_refs: z.array(blogUrl).default([]),
  post_cover: z.strictObject({
    file: z.string().regex(/^[a-z0-9-]+\.webp$/),
    alt: z.string().trim().min(10),
    source: blogUrl,
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }).optional(),
  related_ids: z.array(identifier).default([]),
  media_refs: z.array(webUrl).default([]),
  legacy_redirects: z.array(identifier).default([]),
  revision: label.default("1"),
  gaps: z.array(label).default([]),
}).refine(({ period_start, period_end }) => (
  period_start === undefined || period_end === undefined || period_start <= period_end
), { path: ["period_end"], message: "O ano final precisa ser igual ou posterior ao ano inicial." })
.refine(({ blog_refs, post_cover }) => (
  post_cover === undefined || blog_refs.includes(post_cover.source)
), { path: ["post_cover", "source"], message: "A capa precisa corresponder a um post citado em blog_refs." });
