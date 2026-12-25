"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * The app's content column. The chat fills the viewport beside the sidebar
 * (less the mobile header); every other page sits in the max-width column.
 */
export function AppMain({ children }: { children: ReactNode }) {
  const chat = usePathname() === "/app/chat";
  if (chat) {
    return (
      <div className="h-[calc(100dvh-3.5rem)] min-h-[520px] md:h-dvh">
        {children}
      </div>
    );
  }
  return (
    // A size container the width of the scroll area (scrollbar excluded), so
    // a page can break a row out of the max-width column with `100cqw`, as
    // Profile Compare's columns do.
    <div className="@container/main">
      <div className="mx-auto w-full max-w-7xl px-6 pt-6 pb-12 md:pt-12 md:pb-28 lg:px-8">
        {children}
      </div>
    </div>
  );
}
