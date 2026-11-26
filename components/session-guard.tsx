"use client";

import { useEffect } from "react";
import { SIGNED_IN_ELSEWHERE, newSessionToken, readSessionToken } from "@/lib/session-token";
import { createClient } from "@/lib/supabase/client";

/**
 * Single active session: signs this device out when the account signs in on another one.
 *
 * Compares this device's token (localStorage) with user_sessions.session_token on load,
 * whenever the tab becomes visible again, and on every Realtime UPDATE of the row. On a
 * mismatch it signs out locally and goes to /login with the "signed in elsewhere" notice.
 *
 * A device with no token yet (signed in without the login form: right after registering,
 * from an email link, or before this feature) claims the session instead.
 */
export function SessionGuard() {
  useEffect(() => {
    const supabase = createClient();
    let done = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function kick() {
      if (done) return;
      done = true;
      // The local token is kept on purpose: should the sign-out not clear the cookies, the
      // next page load still sees a mismatch instead of claiming the session back.
      await supabase.auth.signOut({ scope: "local" });
      window.location.replace(`/login?reason=${SIGNED_IN_ELSEWHERE}`);
    }

    async function check(userId: string) {
      if (done) return;
      const { data, error } = await supabase
        .from("user_sessions")
        .select("session_token")
        .eq("user_id", userId)
        .maybeSingle();
      if (error || done) return; // offline, or the migration has not been run: do nothing
      const local = readSessionToken();
      if (data && local && data.session_token !== local) return kick();
      if (!data || !local) {
        const token = local ?? newSessionToken();
        await supabase
          .from("user_sessions")
          .upsert({ user_id: userId, session_token: token, updated_at: new Date().toISOString() });
      }
    }

    let onVisible: (() => void) | null = null;

    (async () => {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user.id;
      if (!userId || done) return;

      await check(userId);
      if (done) return;

      // Realtime checks RLS with the user's JWT, so it hears only this account's row.
      await supabase.realtime.setAuth();
      if (done) return;
      channel = supabase
        .channel(`user_sessions:${userId}`)
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "user_sessions", filter: `user_id=eq.${userId}` },
          (payload) => {
            const token = (payload.new as { session_token?: string }).session_token;
            if (token && token !== readSessionToken()) kick();
          },
        )
        // After a reconnect, updates sent while offline were missed: look again.
        .subscribe((status) => {
          if (status === "SUBSCRIBED") check(userId);
        });

      onVisible = () => {
        if (document.visibilityState === "visible") check(userId);
      };
      document.addEventListener("visibilitychange", onVisible);
    })();

    return () => {
      done = true;
      if (onVisible) document.removeEventListener("visibilitychange", onVisible);
      if (channel) supabase.removeChannel(channel);
    };
  }, []);

  return null;
}
