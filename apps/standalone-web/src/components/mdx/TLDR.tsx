import type React from "react";

/** Bordered summary box with a soft rose glow in the top right corner. */
export function TLDR({ children }: { children: React.ReactNode }) {
  return (
    <section className="border-border flex flex-col gap-3 rounded-[20px] border bg-[radial-gradient(55%_75%_at_88%_0%,oklch(0.9_0.07_12/0.55),transparent_70%)] px-6 py-6 sm:px-[30px] sm:py-[26px] dark:bg-[radial-gradient(55%_75%_at_88%_0%,oklch(0.45_0.12_12/0.35),transparent_70%)] [&_h3]:m-0 [&_h3]:text-[19px] [&_h3]:font-[750] [&_h3]:tracking-[-0.01em] [&_li]:text-base [&_li]:leading-[1.65] [&_p]:text-base [&_p]:leading-[1.65] [&_ul]:gap-2 [&_ul]:pl-5">
      {children}
    </section>
  );
}
