import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { siteUrlFor } from "./lib/site-url";
import { supabaseConfig } from "./lib/supabase/config";

// /reset-password checks the session itself: a hash link (#access_token=...) only signs in
// once the page runs in the browser, so it must not be sent to /login first.
const PUBLIC_PATHS = ["/login", "/register", "/forgot-password", "/reset-password", "/auth/"];

/**
 * Keeps the Supabase session fresh (refreshes the auth cookies) and sends signed-out
 * visitors to the login page. This is only an optimistic check: every page and server
 * action checks the user again (lib/auth.ts), and the database enforces the roles.
 */
export async function proxy(request: NextRequest) {
  // An email link that landed outside /auth/callback (Supabase falls back to the Site URL, e.g.
  // `/?code=...`, when the redirect URL is not allowed): sign in there instead of losing the
  // code on the way to /login.
  const { pathname, searchParams } = request.nextUrl;
  if ((searchParams.has("code") || searchParams.has("token_hash")) && !pathname.startsWith("/auth/")) {
    const callback = siteUrlFor(request.headers, "/auth/callback");
    searchParams.forEach((value, name) => callback.searchParams.set(name, value));
    if (pathname !== "/" && !callback.searchParams.has("next")) callback.searchParams.set("next", pathname);
    return NextResponse.redirect(callback);
  }

  let response = NextResponse.next({ request });
  const { url, key } = supabaseConfig();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([header, value]) => response.headers.set(header, value));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const path = request.nextUrl.pathname;
  if (!data?.claims && !PUBLIC_PATHS.some((p) => path === p || path.startsWith(p))) {
    const login = NextResponse.redirect(siteUrlFor(request.headers, "/login"));
    response.cookies.getAll().forEach((cookie) => login.cookies.set(cookie));
    return login;
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.svg|favicon.ico).*)"],
};
