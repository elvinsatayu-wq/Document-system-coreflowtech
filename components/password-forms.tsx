"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { ErrorNote } from "@/components/ui";
import { requestPasswordReset, updatePassword } from "@/lib/auth-actions";
import { consumeAuthHash } from "@/lib/supabase/auth-hash";
import { createClient } from "@/lib/supabase/client";
import type { ActionState } from "@/lib/types";

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(requestPasswordReset, { error: null });

  if (state.saved) {
    return (
      <div role="status" className="rounded-xl border border-accent/15 bg-accent-soft px-4 py-4 text-sm text-accent">
        <p className="font-medium">ส่งลิงก์เปลี่ยนรหัสผ่านแล้ว</p>
        <p className="mt-1 text-accent/80">
          ถ้า {state.values?.email} มีบัญชีอยู่ในระบบ จะได้รับอีเมลพร้อมลิงก์ตั้งรหัสผ่านใหม่ภายในไม่กี่นาที
          กรุณาเปิดลิงก์ด้วยเบราว์เซอร์นี้ (ตรวจในกล่องจดหมายขยะด้วย)
        </p>
      </div>
    );
  }

  // The reset link comes back to the address this page is open on.
  function submit(form: FormData) {
    form.set("origin", window.location.origin);
    return action(form);
  }

  return (
    <form action={submit} className="grid gap-4">
      <ErrorNote message={state.error} />
      <label className="grid gap-1">
        <span className="field-label">อีเมล</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="username"
          defaultValue={state.values?.email}
          className="input"
        />
      </label>
      <button type="submit" disabled={pending} className="btn btn-primary mt-2 min-h-11 justify-center">
        {pending ? "กำลังส่ง…" : "ส่งลิงก์เปลี่ยนรหัสผ่าน"}
      </button>
    </form>
  );
}

/** After a new password is saved: how long the success message stays before going to /login. */
const RESET_DONE_REDIRECT_MS = 3000;
const LOGIN_AFTER_RESET = "/login?reset=1";

/** The reset link's session: still being read, ready, or missing (link expired or already used). */
type LinkState = "checking" | "ready" | "missing";

/**
 * Signs in from a hash link (#access_token=...&type=recovery) if there is one, then checks that
 * there is a session, from that or from /auth/callback (?code= links).
 */
function useResetSession(): LinkState {
  const [linkState, setLinkState] = useState<LinkState>("checking");
  useEffect(() => {
    let active = true;
    (async () => {
      const fromHash = await consumeAuthHash();
      const ok = fromHash ? fromHash.ok : !!(await createClient().auth.getUser()).data.user;
      if (active) setLinkState(ok ? "ready" : "missing");
    })();
    return () => {
      active = false;
    };
  }, []);
  return linkState;
}

const EXPIRED_LINK = "ลิงก์หมดอายุหรือถูกใช้ไปแล้ว กรุณาขอลิงก์เปลี่ยนรหัสผ่านใหม่";

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(updatePassword, { error: null });
  const router = useRouter();
  const linkState = useResetSession();

  useEffect(() => {
    if (!state.saved) return;
    const timer = setTimeout(() => router.replace(LOGIN_AFTER_RESET), RESET_DONE_REDIRECT_MS);
    return () => clearTimeout(timer);
  }, [state.saved, router]);

  if (state.saved) {
    return (
      <div role="status" className="rounded-xl border border-accent/15 bg-accent-soft px-4 py-4 text-sm text-accent">
        <p className="font-medium">เปลี่ยนรหัสผ่านเรียบร้อยแล้ว</p>
        <p className="mt-1 text-accent/80">กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่ กำลังพาไปหน้าเข้าสู่ระบบ…</p>
        <Link href={LOGIN_AFTER_RESET} replace className="mt-3 inline-block font-medium hover:underline">
          ไปหน้าเข้าสู่ระบบ
        </Link>
      </div>
    );
  }

  if (linkState === "checking") {
    return (
      <p role="status" className="text-sm text-muted">
        กำลังตรวจสอบลิงก์…
      </p>
    );
  }

  if (linkState === "missing") {
    return (
      <div className="grid gap-3">
        <ErrorNote message={EXPIRED_LINK} />
        <Link href="/forgot-password" className="text-sm font-medium text-accent hover:underline">
          ขอลิงก์เปลี่ยนรหัสผ่านใหม่
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="grid gap-4">
      <ErrorNote message={state.error} />
      {state.error === EXPIRED_LINK && (
        <Link href="/forgot-password" className="text-sm font-medium text-accent hover:underline">
          ขอลิงก์เปลี่ยนรหัสผ่านใหม่
        </Link>
      )}
      <label className="grid gap-1">
        <span className="field-label">รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)</span>
        <input name="password" type="password" required minLength={6} autoComplete="new-password" className="input" />
      </label>
      <label className="grid gap-1">
        <span className="field-label">ยืนยันรหัสผ่านใหม่</span>
        <input name="confirm" type="password" required minLength={6} autoComplete="new-password" className="input" />
      </label>
      <button type="submit" disabled={pending} className="btn btn-primary mt-2 min-h-11 justify-center">
        {pending ? "กำลังบันทึก…" : "บันทึกรหัสผ่านใหม่"}
      </button>
    </form>
  );
}
