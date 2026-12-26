"use client";

import type { ComponentProps } from "react";
import Link from "next/link";

import { useAnalytics } from "@/contexts/AnalyticsProvider";

type TrackedLinkProps = ComponentProps<typeof Link> & {
  source: "hero_existing_export" | "final_cta";
};

export function TrackedDataRequestLink({
  source,
  onClick,
  ...props
}: TrackedLinkProps) {
  const { trackEvent } = useAnalytics();

  return (
    <Link
      {...props}
      onClick={(clickEvent) => {
        trackEvent("data_request_upload_clicked", { source });
        onClick?.(clickEvent);
      }}
    />
  );
}
