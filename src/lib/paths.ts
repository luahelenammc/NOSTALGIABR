const baseUrl = import.meta.env.BASE_URL || "/";

export function withBase(path = "") {
  const clean = path.replace(/^\/+/, "");
  const prefix = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return clean ? `${prefix}${clean}` : prefix;
}

export function entryPath(slug: string) {
  return withBase(`wiki/${slug}/`);
}

export function portalPath(slug: string) {
  return withBase(`portais/${slug}/`);
}

export function absolutePath(path = "", site?: URL | string) {
  const relative = withBase(path);
  return site ? new URL(relative, site).toString() : relative;
}
