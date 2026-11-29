import { getCurrentUser } from "@/lib/auth";
import { PayPackageButton } from "@/components/pay-package-button";
import { LINE_OA_URL, PAYMENT_URL } from "@/lib/config";
import { expiredMessage, formatDateTime, TRIAL_DAYS } from "@/lib/subscription";

/** LINE Official Account button, shared with the /expired page. */
export function ContactPageButton({ className = "", primary = true }: { className?: string; primary?: boolean }) {
  return (
    <a
      href={LINE_OA_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={`btn ${primary ? "btn-primary" : ""} ${className}`}
    >
      <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
        <path d="M12 3C6.5 3 2 6.6 2 11c0 3.9 3.5 7.2 8.3 7.9.3.1.8.2.9.5.1.3.1.7 0 1l-.1.9c0 .3-.2 1 .9.6 1.1-.5 6-3.5 8.2-6.1C21.4 14.2 22 12.7 22 11c0-4.4-4.5-8-10-8z" />
      </svg>
      ติดต่อทาง LINE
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
      <a href={LINE_OA_URL} target="_blank" rel="noopener noreferrer" className="font-medium underline">
        ติดต่อเพื่อเปิดใช้งานจริง
      </a>
    </div>
  );
}
