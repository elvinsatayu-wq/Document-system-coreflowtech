import type { ReactNode } from "react";
import { SessionGuard } from "@/components/session-guard";

/** Print pages: no app chrome, but still one account, one device (like app/(app)/layout.tsx). */
export default function PrintLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SessionGuard />
      {children}
    </>
  );
}
