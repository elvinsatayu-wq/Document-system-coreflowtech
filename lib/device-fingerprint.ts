// Browser-only: a SHA-256 of stable device and browser traits, kept with the free trial
// claim of a tax ID (trial_claims.device_fingerprint) so repeated sign-ups from one device
// can be spotted. It is a hint, not proof: the same model and settings can share one.

type NavigatorExtras = Navigator & { deviceMemory?: number };

/** Drawing text differs slightly between GPUs, fonts and drivers. */
function canvasTrait() {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 220;
    canvas.height = 30;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.textBaseline = "top";
    ctx.font = "14px Arial";
    ctx.fillStyle = "#1F06AC";
    ctx.fillRect(0, 0, 110, 30);
    ctx.fillStyle = "rgba(255, 153, 0, 0.7)";
    ctx.fillText("CoreFlow ทดลองใช้ 🧾", 4, 8);
    return canvas.toDataURL();
  } catch {
    return "";
  }
}

/** 64 hex characters, or "" where the browser cannot hash (non-HTTPS pages). */
export async function deviceFingerprint(): Promise<string> {
  try {
    const nav = navigator as NavigatorExtras;
    const traits = [
      nav.userAgent,
      nav.language,
      (nav.languages ?? []).join(","),
      nav.platform,
      nav.hardwareConcurrency,
      nav.deviceMemory ?? "",
      nav.maxTouchPoints,
      `${screen.width}x${screen.height}x${screen.colorDepth}`,
      window.devicePixelRatio,
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      canvasTrait(),
    ].join("|");
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(traits));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  } catch {
    return "";
  }
}
