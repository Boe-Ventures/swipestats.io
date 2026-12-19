import { cn } from "@/components/ui/lib/utils";

/**
 * The hero's color. Rose and lavender, the same pair as the research banner,
 * drift slowly at the top and pool again behind the dashboard window so the
 * page reads as one flow from the banner down into the product. CSS only;
 * the drift stops for people who prefer reduced motion.
 */
export function HeroAurora({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-0 -z-10 overflow-hidden",
        className,
      )}
    >
      {/* Top: continues the banner's pink to violet. */}
      <div className="animate-aurora-a absolute top-[-260px] left-[12%] h-[600px] w-[760px] rounded-full bg-[radial-gradient(closest-side,oklch(0.74_0.17_5/0.30),transparent)] blur-3xl motion-reduce:animate-none dark:bg-[radial-gradient(closest-side,oklch(0.6_0.2_5/0.28),transparent)]" />
      <div className="animate-aurora-b absolute top-[-220px] right-[8%] h-[560px] w-[700px] rounded-full bg-[radial-gradient(closest-side,oklch(0.7_0.14_285/0.26),transparent)] blur-3xl motion-reduce:animate-none dark:bg-[radial-gradient(closest-side,oklch(0.55_0.17_285/0.26),transparent)]" />
      {/* Behind the window: a wide, low pool the dashboard floats on. */}
      <div className="animate-aurora-c absolute inset-x-0 top-[460px] h-[760px] bg-[radial-gradient(42%_46%_at_22%_45%,oklch(0.76_0.15_5/0.30),transparent),radial-gradient(42%_46%_at_78%_45%,oklch(0.72_0.13_285/0.30),transparent)] blur-2xl motion-reduce:animate-none dark:bg-[radial-gradient(42%_46%_at_22%_45%,oklch(0.55_0.18_5/0.26),transparent),radial-gradient(42%_46%_at_78%_45%,oklch(0.5_0.16_285/0.28),transparent)]" />
    </div>
  );
}
