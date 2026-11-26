/**
 * "Pay for a plan" button, shown instead of the free trial (for example when the company's
 * tax ID already had one). href is PAYMENT_URL from lib/config.ts, passed in by a server
 * component so this also works inside client components.
 */
export function PayPackageButton({ href, className = "" }: { href: string; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`btn btn-primary ${className}`}>
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <rect x="2.5" y="5" width="19" height="14" rx="2" />
        <path d="M2.5 10h19M6.5 15h4" strokeLinecap="round" />
      </svg>
      ชำระเงินเพื่อใช้งานแพ็กเกจ
    </a>
  );
}
