import { getCurrentUser } from "@/lib/auth";
import { PayPackageButton } from "@/components/pay-package-button";
import { FACEBOOK_PAGE_URL, PAYMENT_URL } from "@/lib/config";
import { expiredMessage, formatDateTime, TRIAL_DAYS } from "@/lib/subscription";

/** Facebook page button, shared with the /expired page. */
export function ContactPageButton({ className = "", primary = true }: { className?: string; primary?: boolean }) {
  return (
    <a
      href={FACEBOOK_PAGE_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={`btn ${primary ? "btn-primary" : ""} ${className}`}
    >
      <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
        <path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.5V4.4c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.4H8v3h2.6V21z" />
      </svg>
      ติดต่อทางเพจ Facebook
    </a>
  );
}

/**
 * Top-of-page notice for a company on the free trial (days left) or past it (read only).
 * Paid companies, the super admin and pending accounts see nothing. Reads the session,
 * so render it under <Suspense>.
 */
export async function SubscriptionBanner() {
  const subscription = (await getCurrentUser())?.subscription;
  if (!subscription || subscription.state === "active") return null;

  if (subscription.state === "expired") {
    return (
      <div role="alert" className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-bad/25 bg-bad-soft px-4 py-3.5">
        <div className="min-w-60 flex-1 text-sm">
          <p className="font-semibold text-bad">{expiredMessage(subscription)}</p>
          <p className="mt-0.5 text-ink/70">ยังดูข้อมูลเดิมได้ แต่สร้างหรือแก้ไขเอกสาร ลูกค้า และสินค้าไม่ได้จนกว่าจะเปิดใช้งาน</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <PayPackageButton href={PAYMENT_URL} />
          <ContactPageButton primary={false} />
        </div>
      </div>
    );
  }

  const lastDay = subscription.daysLeft <= 1;
  return (
    <div
      role="status"
      className={`mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-4 py-3 text-sm ${
        lastDay ? "border-warn/25 bg-warn-soft text-warn" : "border-accent/15 bg-accent-soft text-accent"
      }`}
    >
      <p className="min-w-60 flex-1">
        ทดลองใช้ฟรี {TRIAL_DAYS} วัน · เหลืออีก <span className="font-semibold">{subscription.daysLeft} วัน</span>
        <span className="opacity-75"> (ถึง {formatDateTime(subscription.trialEndsAt)})</span>
      </p>
      <a href={FACEBOOK_PAGE_URL} target="_blank" rel="noopener noreferrer" className="font-medium underline">
        ติดต่อเพจเพื่อเปิดใช้งานจริง
      </a>
    </div>
  );
}
