"use client";

import { useEffect } from "react";
import { consumeAuthHash, readAuthHash } from "@/lib/supabase/auth-hash";

/**
 * Handles an email link that arrived as a hash on any page (e.g. the Site URL `/`, which the
 * proxy sends on to /login with the hash kept): a password reset opens /reset-password, any
 * other link goes to the dashboard. /reset-password reads the hash itself.
 *
 * Hash links always arrive as a full page load, so this runs once, on mount. It reads
 * window.location rather than navigation hooks so the root layout stays prerenderable.
 */
export function AuthHashHandler() {
  useEffect(() => {
    if (window.location.pathname === "/reset-password") return;
    if (readAuthHash()?.kind !== "session") return;
    consumeAuthHash().then((result) => {
      if (!result) return;
      if (result.recovery) window.location.replace(result.ok ? "/reset-password" : "/forgot-password?expired=1");
      else if (result.ok) window.location.replace("/");
    });
  }, []);

  return null;
}
