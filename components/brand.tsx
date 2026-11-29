import Image from "next/image";
import mark from "@/public/coreflow-mark.png";

/** The app's name, shown as text beside BrandMark (the mark itself carries no wordmark). */
export const BRAND_NAME = "CoreFlow Tech";

/** One line under BRAND_NAME describing the whole app, not any single document type. */
export const BRAND_TAGLINE = "ระบบจัดการเอกสารทางธุรกิจ";

/** CoreFlow Tech mark on a white tile, sized by the caller. "glass" sits on the brand color, "solid" on white. */
export function BrandMark({ className = "", tone = "glass" }: { className?: string; tone?: "glass" | "solid" }) {
  const ring = tone === "solid" ? "ring-1 ring-line" : "shadow-sm";
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-xl bg-white p-1.5 ${ring} ${className}`}>
      <Image src={mark} alt="" className="size-full object-contain" priority />
    </span>
  );
}
