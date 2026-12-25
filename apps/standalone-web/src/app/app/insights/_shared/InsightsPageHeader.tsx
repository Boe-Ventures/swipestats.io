"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/components/ui/lib/utils";
import { AppLogo, type LogoApp } from "@/components/AppLogo";

/** The app's page header on an insights page: name, period, actions. */
export function InsightsPageHeader({
  app,
  logo,
  period,
  actions,
  tabs,
}: {
  app: string;
  logo?: LogoApp;
  period: string | null;
  actions?: React.ReactNode;
  /** The overview's path, for the owner's tabs under the title. */
  tabs?: string;
}) {
  const header = (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-foreground flex items-center gap-3 text-[clamp(30px,4vw,40px)] leading-[1.05] font-bold tracking-[-0.035em]">
          {logo && (
            <AppLogo app={logo} className="size-[1em] rounded-[0.28em]" />
          )}
          {app}
        </h1>
        {period && <p className="text-muted-foreground text-sm">{period}</p>}
      </div>
      {actions}
    </header>
  );
  if (!tabs) return header;
  return (
    <div className="flex flex-col gap-5">
      {header}
      <InsightsTabs app={app} overview={tabs} />
    </div>
  );
}

function InsightsTabs({ app, overview }: { app: string; overview: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={app} className="flex gap-6 border-b">
      {[
        { label: "Overview", href: overview },
        { label: "Messages", href: `${overview}/messages` },
      ].map(({ label, href }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "focus-visible:ring-ring/50 -mb-px border-b-2 px-0.5 py-3 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px]",
              active
                ? "border-primary text-foreground"
                : "text-muted-foreground hover:text-foreground border-transparent",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
