"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowRight, Layers, Upload } from "lucide-react";

import { AppLogo, type LogoApp } from "@/components/AppLogo";
import { Card } from "@/components/ui/card";
import { useDomain } from "@/domain/react";

type App = "tinder" | "hinge";

const LABEL = { tinder: "Tinder", hinge: "Hinge", raya: "Raya" } as const;

type NextItem = {
  /** An icon on a tinted tile, or an app's logo. */
  mark: { icon: typeof Upload; tone: string } | { app: LogoApp };
  title: string;
  note: string;
  href: string;
};

/**
 * Where to go after reading one app's insights: refresh this app's export,
 * add an app you have not uploaded, and see every app together.
 */
export function InsightsNextRow({
  app,
  dataTo,
}: {
  app: App;
  /** Last day in this app's export, for "data to Dec 2026". */
  dataTo: Date | null;
}) {
  const domain = useDomain();
  const { data } = useQuery(
    domain.user.getUploadedProfiles.queryOptions({ input: undefined }),
  );
  if (!data) return null;

  const have = (["tinder", "hinge", "raya"] as const).filter(
    (k) => data[k].length > 0,
  );
  const missing = (["hinge", "raya", "tinder"] as const).find(
    (k) => !have.includes(k),
  );
  const added = have.map((k) => LABEL[k]).join(" · ");

  const items: NextItem[] = [
    {
      mark: { icon: Upload, tone: "bg-primary/10 text-primary" },
      title: "Upload a newer export",
      note: `${LABEL[app]}${dataTo ? ` · data to ${format(dataTo, "MMM yyyy")}` : ""}`,
      href: `/upload/${app}`,
    },
  ];
  if (missing) {
    items.push({
      mark: { app: missing },
      title: `Add ${LABEL[missing]}`,
      note: `${added} added`,
      href: `/upload/${missing}`,
    });
  }
  if (data.tinder.length > 0 && data.hinge.length > 0) {
    items.push({
      mark: { icon: Layers, tone: "bg-muted text-foreground" },
      title: "All apps",
      note: "Tinder · Hinge combined",
      href: "/app/insights/all",
    });
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold tracking-tight">Next</h2>
      <Card
        className={`grid gap-0 divide-y py-0 md:divide-x md:divide-y-0 ${
          items.length === 3
            ? "md:grid-cols-3"
            : items.length === 2
              ? "md:grid-cols-2"
              : ""
        }`}
      >
        {items.map((item) => (
          <Link
            key={item.title}
            href={item.href}
            className="hover:bg-muted/40 group flex items-center gap-3.5 px-5 py-4 transition-colors"
          >
            {"app" in item.mark ? (
              <AppLogo app={item.mark.app} className="size-9 rounded-lg" />
            ) : (
              <span
                className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${item.mark.tone}`}
              >
                <item.mark.icon className="size-4" />
              </span>
            )}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-semibold">{item.title}</span>
              <span className="ss-mono text-muted-foreground truncate text-xs">
                {item.note}
              </span>
            </span>
            <ArrowRight className="text-muted-foreground size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        ))}
      </Card>
    </section>
  );
}
