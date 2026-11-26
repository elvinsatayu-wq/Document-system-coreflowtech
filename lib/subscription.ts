// Free trial / paid plan of a company (companies.subscription_status, trial_ends_at).
// The database enforces it (app_can_write() in supabase/schema.sql); this only decides
// what the app shows, and must agree with that rule.

export type SubscriptionStatus = "trial" | "active" | "expired";

export type Subscription = {
  /** As stored. */
  status: SubscriptionStatus;
  /** What applies now: a trial past its end date is "expired" (read only). */
  state: SubscriptionStatus;
  trialEndsAt: string;
  /** Whole days left in the trial, rounded up (0 once it has ended). */
  daysLeft: number;
};

export const TRIAL_DAYS = 7;

export const SUBSCRIPTION_LABEL: Record<SubscriptionStatus, string> = {
  trial: "ทดลองใช้",
  active: "ใช้งานจริง",
  expired: "หมดอายุ",
};

export function subscriptionOf(status: string, trialEndsAt: string, now = new Date()): Subscription {
  const stored: SubscriptionStatus = status === "active" || status === "expired" ? status : "trial";
  const msLeft = Date.parse(trialEndsAt) - now.getTime();
  const state = stored === "trial" && !(msLeft > 0) ? "expired" : stored;
  return {
    status: stored,
    state,
    trialEndsAt,
    daysLeft: stored === "trial" ? Math.max(0, Math.ceil(msLeft / 86_400_000)) : 0,
  };
}

/** Shown when a company can no longer change data. */
export function expiredMessage(subscription: Subscription) {
  return subscription.status === "trial"
    ? `ช่วงทดลองใช้ฟรี ${TRIAL_DAYS} วันหมดอายุแล้ว กรุณาติดต่อทางเพจเพื่อเปิดใช้งานต่อ`
    : "บริษัทของคุณหมดอายุการใช้งานแล้ว กรุณาติดต่อทางเพจเพื่อเปิดใช้งานต่อ";
}

const thaiDateTime = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Bangkok",
});

/** A timestamp in Thai time, e.g. "29 พ.ย. 2569 14:05". */
export function formatDateTime(iso: string) {
  return thaiDateTime.format(new Date(iso));
}

/**
 * A tax ID as typed, without spaces and dashes: "0-1055-12345-67-8" -> "0105512345678".
 * Same rule as public.normalize_tax_id() in supabase/schema.sql.
 */
export function normalizeTaxId(value: string) {
  return value.replace(/[\s‐‑‒–—−-]/g, "");
}
