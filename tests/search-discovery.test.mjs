import assert from "node:assert/strict";
import test from "node:test";
import { editorialSitemapPages, renderSitemapXml } from "../src/lib/search-discovery.ts";

test("sitemap lists only canonical editorial pages and published entries", () => {
  const pages = editorialSitemapPages(["internet", "games"], [
    { slug: "msn-messenger", updated: "2026-12-04" },
    { slug: "super-mario-world", updated: "2026-12-03" },
  ]);

  assert.deepEqual(pages, [
    { path: "" },
    { path: "wiki/" },
    { path: "portais/" },
    { path: "fontes/" },
    { path: "sobre/" },
    { path: "portais/internet/" },
    { path: "portais/games/" },
    { path: "wiki/msn-messenger/", lastmod: "2026-12-04" },
    { path: "wiki/super-mario-world/", lastmod: "2026-12-03" },
  ]);
  assert.equal(pages.some(({ path }) => ["busca/", "aleatorio/", "contribuir/"].includes(path)), false);
});

test("sitemap emits escaped XML and preserves only supplied lastmod dates", () => {
  const xml = renderSitemapXml([
    { loc: "https://example.test/wiki/a?x=1&y=2", lastmod: "2026-12-04" },
    { loc: "https://example.test/wiki/b" },
  ]);

  assert.match(xml, /https:\/\/example\.test\/wiki\/a\?x=1&amp;y=2/);
  assert.match(xml, /<lastmod>2026-12-04<\/lastmod>/);
  assert.doesNotMatch(xml, /wiki\/b<\/loc><lastmod>/);
});
