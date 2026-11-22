import Image from "next/image";
import mark from "@/public/coreflow-mark.png";

/** The app's name, shown as text beside BrandMark (the mark itself carries no wordmark). */
export const BRAND_NAME = "CoreFlow Tech";

/** CoreFlow Tech mark on a white tile, sized by the caller. "glass" sits on the brand color, "solid" on white. */
export function BrandMark({ className = "", tone = "glass" }: { className?: string; tone?: "glass" | "solid" }) {
  const ring = tone === "solid" ? "ring-1 ring-line" : "shadow-sm";
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-xl bg-white p-1.5 ${ring} ${className}`}>
      <Image src={mark} alt="" className="size-full object-contain" priority />
    </span>
  );
}
