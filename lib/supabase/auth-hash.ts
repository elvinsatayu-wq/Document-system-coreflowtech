// Email links in the implicit format: Supabase puts the session in the URL hash
// (#access_token=...&refresh_token=...&type=recovery) or an error (#error_code=otp_expired).
// The server never sees a hash and the browser client (PKCE flow) ignores it, so it is read here.
// Browser only.

import { createClient } from "./client";

export type AuthHash =
  | { kind: "session"; accessToken: string; refreshToken: string; type: string | null }
  | { kind: "error"; code: string; description: string | null };

/** The auth part of the current URL hash, or null when there is none. */
export function readAuthHash(): AuthHash | null {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  if (accessToken && refreshToken) return { kind: "session", accessToken, refreshToken, type: params.get("type") };
  const code = params.get("error_code") ?? params.get("error");
  if (code) return { kind: "error", code, description: params.get("error_description") };
  return null;
}

/** Removes the tokens from the address bar (and so from history), keeping the path and query. */
function clearHash() {
  window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
}

/**
 * Signs in from the session in the hash (the auth cookies are set, so the server sees it too)
 * and clears the hash. Returns the link's result, or null when the hash holds no auth data.
 */
export async function consumeAuthHash(): Promise<{ ok: boolean; recovery: boolean } | null> {
  const hash = readAuthHash();
  if (!hash) return null;
  clearHash();
  if (hash.kind === "error") return { ok: false, recovery: false };
  const { error } = await createClient().auth.setSession({
    access_token: hash.accessToken,
    refresh_token: hash.refreshToken,
  });
  return { ok: !error, recovery: hash.type === "recovery" };
}
