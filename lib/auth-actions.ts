"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { subscriptionOf } from "./subscription";
import { createClient } from "./supabase/server";
import type { ActionState } from "./types";

/**
 * The site's public address, used in the links in Supabase emails. SITE_URL in .env.local
 * (e.g. https://app.example.com) wins; otherwise the address the request came in on. The
 * address must also be in Supabase: Authentication -> URL Configuration -> Redirect URLs.
 */
async function siteOrigin() {
  const fromEnv = process.env.SITE_URL?.trim().replace(/\/+$/, "");
  if (fromEnv) return fromEnv;
  const h = await headers();
  const origin = h.get("origin");
  if (origin && origin !== "null") return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return "http://localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/**
 * window.location.origin sent by the form, used when it is the same site the request came to
 * (so a forged value cannot point the link elsewhere); otherwise siteOrigin().
 */
async function formOrigin(value: FormDataEntryValue | null) {
  try {
    const url = new URL(String(value ?? ""));
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    if ((url.protocol === "https:" || url.protocol === "http:") && url.host === host) return url.origin;
  } catch {
    // Not a URL: fall through.
  }
  return siteOrigin();
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function authMessage(message: string) {
  if (/invalid login credentials/i.test(message)) return "อีเมลหรือรหัสผ่านไม่ถูกต้อง";
  if (/email not confirmed/i.test(message)) return "กรุณายืนยันอีเมลจากลิงก์ที่ส่งไปก่อนเข้าสู่ระบบ";
  if (/already registered|already been registered/i.test(message)) return "อีเมลนี้สมัครไว้แล้ว";
  if (/password should be at least/i.test(message)) return "รหัสผ่านต้องยาวอย่างน้อย 6 ตัวอักษร";
  if (/signups? not allowed|signup is disabled/i.test(message)) return "ระบบปิดการสมัครสมาชิก กรุณาติดต่อผู้ดูแลระบบ";
  if (/rate limit/i.test(message)) return "ทำรายการบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่";
  return `เข้าสู่ระบบไม่สำเร็จ: ${message}`;
}

export async function login(_prev: ActionState, form: FormData): Promise<ActionState> {
  const email = String(form.get("email") ?? "").trim();
  const supabase = await createClient();
  const { data: signedIn, error } = await supabase.auth.signInWithPassword({
    email,
    password: String(form.get("password") ?? ""),
  });
  if (error) return { error: authMessage(error.message), values: { email } };

  // Single active session: this device (its token is already in localStorage, see
  // components/login-form.tsx) becomes the only one. Every other device hears the UPDATE
  // through Realtime and signs out (components/session-guard.tsx); their refresh tokens are
  // revoked here as well. A failure here does not stop the sign-in.
  const sessionToken = String(form.get("session_token") ?? "");
  if (UUID_RE.test(sessionToken)) {
    const { error: claimError } = await supabase
      .from("user_sessions")
      .upsert({ user_id: signedIn.user.id, session_token: sessionToken, updated_at: new Date().toISOString() });
    if (claimError) console.error("user_sessions upsert failed", claimError);
  }
  const { error: othersError } = await supabase.auth.signOut({ scope: "others" });
  if (othersError) console.error("signOut others failed", othersError);

  // A company whose free trial (or plan) has ended lands on the notice page first.
  const { data: profile } = await supabase
    .from("profiles")
    .select("companies(subscription_status, trial_ends_at)")
    .eq("id", signedIn.user.id)
    .maybeSingle();
  const company = profile?.companies as unknown as { subscription_status: string; trial_ends_at: string } | null;
  if (company && subscriptionOf(company.subscription_status, company.trial_ends_at).state === "expired") {
    redirect("/expired");
  }
  redirect("/");
}

export async function register(_prev: ActionState, form: FormData): Promise<ActionState> {
  const name = String(form.get("name") ?? "").trim();
  const company = String(form.get("company") ?? "").trim();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const values = { name, company, email };
  if (!name) return { error: "กรุณากรอกชื่อ", values };
  if (!company) return { error: "กรุณากรอกชื่อบริษัท", values };
  if (company.length > 200) return { error: "ชื่อบริษัทยาวเกิน 200 ตัวอักษร", values };
  if (password.length < 6) return { error: "รหัสผ่านต้องยาวอย่างน้อย 6 ตัวอักษร", values };
  if (password !== String(form.get("confirm") ?? "")) return { error: "รหัสผ่านทั้งสองช่องไม่ตรงกัน", values };

  const origin = await siteOrigin();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    // company_name: the database creates this company on a 7-day free trial and makes the
    // account its admin (handle_new_user in supabase/schema.sql), no approval needed.
    options: { data: { full_name: name, company_name: company }, emailRedirectTo: `${origin}/auth/callback` },
  });
  if (error) return { error: authMessage(error.message), values };
  // With "Confirm email" on, there is no session until the link in the email is opened.
  if (!data.session) return { error: null, saved: true, values };
  redirect("/");
}

/** Sends a password reset link. The reply is the same whether or not the email has an account. */
export async function requestPasswordReset(_prev: ActionState, form: FormData): Promise<ActionState> {
  const email = String(form.get("email") ?? "").trim();
  const values = { email };
  if (!email) return { error: "กรุณากรอกอีเมล", values };

  const origin = await formOrigin(form.get("origin"));
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });
  // Other errors are not shown, so the form does not reveal which emails have an account.
  if (error && /rate limit/i.test(error.message)) return { error: authMessage(error.message), values };
  return { error: null, saved: true, values };
}

/** Sets a new password for the signed-in user (the session comes from the reset link), then signs out. */
export async function updatePassword(_prev: ActionState, form: FormData): Promise<ActionState> {
  const password = String(form.get("password") ?? "");
  if (password.length < 6) return { error: "รหัสผ่านต้องยาวอย่างน้อย 6 ตัวอักษร" };
  if (password !== String(form.get("confirm") ?? "")) return { error: "รหัสผ่านทั้งสองช่องไม่ตรงกัน" };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { error: "ลิงก์หมดอายุหรือถูกใช้ไปแล้ว กรุณาขอลิงก์เปลี่ยนรหัสผ่านใหม่" };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (/should be different/i.test(error.message)) return { error: "รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม" };
    if (/password should be at least|rate limit/i.test(error.message)) return { error: authMessage(error.message) };
    return { error: `เปลี่ยนรหัสผ่านไม่สำเร็จ: ${error.message}` };
  }
  // The reset link's session ends here, on every device: the form shows the result, then
  // sends the user to /login to sign in with the new password.
  const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
  if (signOutError) console.error("signOut after password reset failed", signOutError);
  return { error: null, saved: true };
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
