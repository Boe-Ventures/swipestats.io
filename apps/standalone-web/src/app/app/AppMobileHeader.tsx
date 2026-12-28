import { Menu } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { SwipeStatsMark } from "@/components/ui/SwipeStatsMark";

export function AppMobileHeader({
  home,
  children,
}: {
  home: string;
  children?: ReactNode;
}) {
  return (
    <header className="bg-background/95 sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b px-3 backdrop-blur md:hidden">
      <SidebarTrigger className="size-10" aria-label="Open navigation">
        <Menu className="size-5" />
      </SidebarTrigger>
      <Link href={home} className="flex h-10 items-center gap-2">
        <SwipeStatsMark tile className="size-6 shrink-0" />
        <span className="text-[15px] font-extrabold tracking-[-0.03em]">
          SwipeStats
        </span>
      </Link>
      {children}
    </header>
  );
}
