// The site's public address, the base of every absolute URL the server builds: redirects in
// proxy.ts and /auth/callback, and the links in Supabase emails.
//
// Never request.url: behind a host's proxy (e.g. Render) the app listens on localhost:PORT, so
// request.url is http://localhost:10000/... and redirects built from it leave the real domain.

/** Headers as both NextRequest.headers and next/headers' headers() give them. */
type HeaderSource = { get(name: string): string | null };

/** First value of a header that a proxy may have sent as a comma separated list. */
function first(value: string | null) {
  return value?.split(",")[0]?.trim() || null;
}

/**
 * SITE_URL, else NEXT_PUBLIC_SITE_URL (e.g. https://app.example.com, no trailing slash needed),
 * else x-forwarded-proto + x-forwarded-host (or host) of the request.
 */
export function siteUrl(h: HeaderSource): string {
  const fromEnv = (process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL)?.trim().replace(/\/+$/, "");
  if (fromEnv) return fromEnv;
  const host = first(h.get("x-forwarded-host")) ?? first(h.get("host"));
  if (!host) return "http://localhost:3000";
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
  const proto = first(h.get("x-forwarded-proto")) ?? (local ? "http" : "https");
  return `${proto}://${host}`;
}

/** An absolute URL on this site for `path` (a same-site path such as /login?x=1). */
export function siteUrlFor(h: HeaderSource, path: string): URL {
  return new URL(path, `${siteUrl(h)}/`);
}
