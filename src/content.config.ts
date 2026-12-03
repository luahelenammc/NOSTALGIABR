import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { entrySchema } from "./lib/entry-schema.ts";

const entries = defineCollection({
  loader: glob({ base: "./src/content/entries", pattern: "**/*.md" }),
  schema: entrySchema,
});

export const collections = { entries };
