import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BRAND_NAME, BRAND_TAGLINE, BrandMark } from "@/components/brand";
import { PayPackageButton } from "@/components/pay-package-button";
import { ContactPageButton } from "@/components/subscription-banner";
import { getCurrentUser } from "@/lib/auth";
import { logout } from "@/lib/auth-actions";
import { PAYMENT_URL } from "@/lib/config";
import { expiredMessage } from "@/lib/subscription";

export const metadata: Metadata = { title: `หมดช่วงทดลองใช้ · ${BRAND_TAGLINE}` };

/** Shown after sign-in when the company's free trial (or plan) has ended. */
async function ExpiredNotice() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.superAdmin) redirect("/users");
  const subscription = user.subscription;
  if (!subscription) redirect("/pending");
  if (subscription.state !== "expired") redirect("/");

  return (
    <>
      <h1 className="text-2xl leading-snug font-semibold text-bad">{expiredMessage(subscription)}</h1>
      <p className="mt-3 text-sm text-muted">
        ข้อมูลทั้งหมดของบริษัทยังอยู่ครบ คุณยังเข้าไปดูเอกสาร ลูกค้า และสินค้าเดิมได้
        แต่จะสร้างหรือแก้ไขไม่ได้จนกว่าจะเปิดใช้งานต่อ
      </p>
      <div className="mt-8 grid gap-3">
        <PayPackageButton href={PAYMENT_URL} className="min-h-11" />
        <ContactPageButton primary={false} className="min-h-11" />
        <Link href="/" className="btn min-h-11">
          ดูข้อมูลเดิม (อ่านอย่างเดียว)
        </Link>
      </div>
    </>
  );
}

export default function ExpiredPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface px-4 py-12 sm:px-8">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center gap-3">
          <BrandMark tone="solid" className="size-10" />
          <p className="font-semibold text-accent">{BRAND_NAME}</p>
        </div>
        <Suspense>
          <ExpiredNotice />
        </Suspense>
        <form action={logout} className="mt-6 text-center">
          <button type="submit" className="text-sm text-muted hover:text-ink hover:underline">
            ออกจากระบบ
          </button>
        </form>
      </div>
    </main>
  );
}
