"use client";

import { AppLogo } from "@/components/AppLogo";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import {
  APP_NAMES,
  UPLOAD_APPS,
  useAddedApps,
  type UploadApp,
} from "./_components/apps";
import { UploadHeader } from "./_components/UploadHeader";

const WHERE: Record<UploadApp, string> = {
  tinder: "Zip from Tinder's email",
  hinge: "Zip from Hinge's email",
  raya: "Zip from Raya support",
  bumble: "Coming soon",
};

/** The first step of the upload: one click on your app opens its own page. */
export function UploadPicker() {
  const added = useAddedApps();
  return (
    <div className="flex flex-col gap-5 @4xl/main:gap-7">
      <UploadHeader title="Add your dating data" />
      <ul className="bg-card divide-y overflow-hidden rounded-[20px] border @4xl/main:grid @4xl/main:grid-cols-4 @4xl/main:gap-4 @4xl/main:divide-y-0 @4xl/main:overflow-visible @4xl/main:rounded-none @4xl/main:border-0 @4xl/main:bg-transparent">
        {UPLOAD_APPS.map((app) => {
          return (
            <li key={app} className="min-w-0">
              <Link
                href={`/upload/${app}`}
                className="group hover:bg-muted/50 focus-visible:ring-primary @4xl/main:bg-card @4xl/main:hover:bg-card @4xl/main:hover:border-foreground/25 flex items-center gap-3.5 p-4 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset @4xl/main:h-full @4xl/main:flex-col @4xl/main:items-stretch @4xl/main:gap-4.5 @4xl/main:rounded-[20px] @4xl/main:border @4xl/main:p-5.5"
              >
                <AppLogo
                  app={app}
                  className="size-11 rounded-xl @4xl/main:size-12 @4xl/main:rounded-[13px]"
                />
                <span className="min-w-0 flex-1">
                  <span className="text-foreground block font-semibold @4xl/main:text-[19px] @4xl/main:leading-[26px] @4xl/main:font-bold @4xl/main:tracking-[-0.02em]">
                    {APP_NAMES[app]}
                  </span>
                  <span className="text-muted-foreground block text-sm">
                    {WHERE[app]}
                  </span>
                </span>
                <span className="text-muted-foreground @4xl/main:text-primary flex items-center justify-between text-[15px] font-semibold">
                  <span className="hidden @4xl/main:inline">
                    {app === "bumble"
                      ? "Join waitlist"
                      : added.has(app)
                        ? "Update"
                        : "Choose"}
                  </span>
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="text-muted-foreground text-sm">
        SwipeStats is not affiliated with these apps.
      </p>
    </div>
  );
}
