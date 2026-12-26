import type { ReactNode } from "react";
import Link from "next/link";

import { SwipeStatsMark } from "@/components/ui/SwipeStatsMark";

/** Split auth page: the form on the left, a dark ink panel on the right (hidden on phones). */
export function AuthShell({
  children,
  aside,
}: {
  children: ReactNode;
  aside: ReactNode;
}) {
  return (
    <div className="bg-background text-foreground flex min-h-screen flex-wrap">
      <main className="flex min-w-0 flex-[1_1_480px] flex-col gap-7 px-5 pt-5 pb-7 sm:gap-12 sm:px-12 sm:pt-8 sm:pb-12">
        <Link href="/" className="flex items-center gap-2.5 self-start">
          <SwipeStatsMark tile className="size-7" />
          <span className="text-lg font-extrabold tracking-[-0.03em]">
            SwipeStats
          </span>
        </Link>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-[420px]">{children}</div>
        </div>
        <p className="ss-mono text-muted-foreground text-xs leading-[18px]">
          By continuing you agree to the{" "}
          <Link href="/tos" className="underline">
            terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline">
            privacy policy
          </Link>
          .
        </p>
      </main>
      <aside className="ss-ink hidden flex-[1_1_480px] flex-col justify-end gap-8 px-14 py-16 md:flex">
        {aside}
      </aside>
    </div>
  );
}

/** "or" divider with hairlines either side. */
export function AuthOr() {
  return (
    <p className="ss-label before:bg-border after:bg-border flex items-center gap-3 before:h-px before:flex-1 after:h-px after:flex-1">
      or
    </p>
  );
}

/** Light rose for labels on the ink panel. */
export const inkRose = "text-[oklch(0.81_0.1_13)]";
