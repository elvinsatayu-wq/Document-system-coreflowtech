"use client";

import { useState, useTransition } from "react";
import { setCompanySubscription } from "@/lib/actions";
import { SUBSCRIPTION_LABEL, type SubscriptionStatus } from "@/lib/subscription";

const BADGE: Record<SubscriptionStatus, string> = {
  trial: "bg-accent-soft text-accent",
  active: "bg-good-soft text-good",
  expired: "bg-bad-soft text-bad",
};

export function SubscriptionBadge({ state }: { state: SubscriptionStatus }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${BADGE[state]}`}>
      {SUBSCRIPTION_LABEL[state]}
    </span>
  );
}

/**
 * Super admin buttons for one company: activate (paid), extend the trial, or suspend.
 * `state` is what applies now (a trial past its end is "expired").
 */
export function CompanySubscriptionActions({
  companyId,
  name,
  state,
}: {
  companyId: string;
  name: string;
  state: SubscriptionStatus;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function change(status: SubscriptionStatus, extendDays: number | null, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    startTransition(async () => {
      const result = await setCompanySubscription(companyId, status, extendDays);
      setError(result.error);
    });
  }

  const small = "btn min-h-8 px-2.5 text-xs";
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <span className="flex flex-wrap justify-end gap-1.5">
        {state !== "active" && (
          <button
            type="button"
            disabled={pending}
            className={`${small} btn-primary`}
            onClick={() => change("active", null)}
          >
            เปิดใช้งาน (Active)
          </button>
        )}
        {state !== "active" && (
          <>
            <button type="button" disabled={pending} className={small} onClick={() => change("trial", 7)}>
              +7 วัน
            </button>
            <button type="button" disabled={pending} className={small} onClick={() => change("trial", 30)}>
              +30 วัน
            </button>
          </>
        )}
        {state !== "expired" && (
          <button
            type="button"
            disabled={pending}
            className={`${small} btn-danger`}
            onClick={() =>
              change("expired", null, `ระงับการใช้งานของ ${name}? บริษัทจะดูข้อมูลได้อย่างเดียว สร้างหรือแก้ไขไม่ได้`)
            }
          >
            ระงับ
          </button>
        )}
      </span>
      {error && (
        <span role="alert" className="max-w-72 text-xs whitespace-normal text-bad">
          {error}
        </span>
      )}
    </span>
  );
}
