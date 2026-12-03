import { defineConfig } from "astro/config";

const site = process.env.ASTRO_SITE || "https://luahelenammc.github.io";
const base = process.env.ASTRO_BASE ?? (process.env.GITHUB_ACTIONS === "true" ? "/NOSTALGIABR" : "");

export default defineConfig({
  site,
  base,
  output: "static",
  trailingSlash: "always",
  build: {
    format: "directory",
  },
});
