// Single active session: this device's session_token, kept in localStorage. The device that
// signed in last owns public.user_sessions.session_token; any other device signs itself out
// (components/session-guard.tsx). Browser only.

const KEY = "coreflow.session_token";

/** Query value of /login?reason=... after a device was signed out by a newer sign-in. */
export const SIGNED_IN_ELSEWHERE = "signed-in-elsewhere";

export const SIGNED_IN_ELSEWHERE_MESSAGE = "บัญชีของคุณถูกเข้าสู่ระบบจากอุปกรณ์อื่น";

export function readSessionToken(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // storage blocked (private mode settings)
  }
}

/** Makes a fresh token for a sign-in on this device and keeps it. */
export function newSessionToken(): string {
  const token = crypto.randomUUID();
  try {
    localStorage.setItem(KEY, token);
  } catch {
    // Without storage the guard will claim the session again on the next page load.
  }
  return token;
}
