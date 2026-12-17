"use client";
import { usePathname } from "next/navigation";
export function AppMain({ children }: { children: React.ReactNode }) {
  const chat = usePathname() === "/app/chat";
  return (
    <main
      className={
        chat
          ? "h-[calc(100dvh-81px)] min-h-[520px]"
          : "mx-auto max-w-7xl px-6 py-12 lg:px-8"
      }
    >
      {children}
    </main>
  );
}
