import inventory from "../data/blog-sources.json";

interface BlogSource {
  blogger_id: string;
  canonical_url: string;
  published_at: string;
  reason: string;
  title: string;
}

interface BlogSourceCatalog {
  retrieved_at: string;
  entries: readonly BlogSource[];
}

// The content validator checks the imported inventory before each build.
export const blogSourceCatalog = inventory as unknown as BlogSourceCatalog;
