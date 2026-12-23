"use client";

import { differenceInYears, format } from "date-fns";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { InsightsPageHeader } from "@/app/app/insights/_shared/InsightsPageHeader";
import { cn } from "@/components/ui/lib/utils";

import { useTinderProfile } from "../TinderProfileProvider";

/** The title shared by the Tinder pages, with the owner's tabs under it. */
export function TinderPageHeader({ actions }: { actions?: React.ReactNode }) {
  const { profile, tinderId, isOwner } = useTinderProfile();
  const pathname = usePathname();
  const years = differenceInYears(profile.lastDayOnApp, profile.firstDayOnApp);
  const period = `${format(profile.firstDayOnApp, "MMM yyyy")} to ${format(profile.lastDayOnApp, "MMM yyyy")}${years > 0 ? ` · ${years} ${years === 1 ? "year" : "years"}` : ""}`;
  const home = `/app/insights/tinder/${tinderId}`;

  return (
    <div className="flex flex-col gap-5">
      <InsightsPageHeader
        app="Tinder"
        logo="tinder"
        period={period}
        actions={actions}
      />
      {isOwner && (
        <nav aria-label="Tinder" className="flex gap-6 border-b">
          {[
            { label: "Overview", href: home },
            { label: "Messages", href: `${home}/messages` },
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
      )}
    </div>
  );
}
