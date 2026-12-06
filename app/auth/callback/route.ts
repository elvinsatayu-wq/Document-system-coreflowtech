// Landing page of the links in Supabase emails (confirm email, reset password): signs the
// user in from the link, then goes to `next`. A password reset link always ends on
// /reset-password, even when Supabase dropped `next` (it does when the redirect URL is not in
// the project's Redirect URLs list and it falls back to the Site URL; proxy.ts forwards those
// `/?code=` links here).
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { siteUrlFor } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

const RESET_PASSWORD = "/reset-password";

/** Same-site paths only, so the link cannot send anyone to another website. */
function safeNext(next: string | null) {
  return next && /^\/(?![/\\])/.test(next) ? next : "/";
}

/** True when the session came from a password reset link (Supabase marks it in the JWT's amr). */
function isRecovery(amr: unknown) {
  return Array.isArray(amr) && amr.some((entry) => (typeof entry === "string" ? entry : entry?.method) === "recovery");
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  let next = safeNext(params.get("next"));

  const supabase = await createClient();
  let signedIn = false;
  if (code) {
    // PKCE link (the default): needs the code verifier cookie set when the reset was requested,
    // so it works only in the browser that asked for the link.
    signedIn = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type) {
    // Email template that links with {{ .TokenHash }}: works in any browser.
    signedIn = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
  }

  if (signedIn) {
    if (type === "recovery") next = RESET_PASSWORD;
    else if (next !== RESET_PASSWORD) {
      const { data } = await supabase.auth.getClaims();
      if (isRecovery(data?.claims?.amr)) next = RESET_PASSWORD;
    }
    return NextResponse.redirect(siteUrlFor(request.headers, next));
  }

  const failed = next === RESET_PASSWORD || type === "recovery" ? "/forgot-password?expired=1" : "/login?confirm=failed";
  return NextResponse.redirect(siteUrlFor(request.headers, failed));
}
