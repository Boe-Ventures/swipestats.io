"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { AppName } from "@/components/AppLogo";
import { CtaSplit } from "@/app/(marketing)/_components/CtaSplit";
import { marketingButton } from "@/app/(marketing)/_components/marketing-ui";
import { withInternalUtm } from "@/lib/cta-links";

// The demo app shell pulls in the charts, so its code only loads when the
// band comes near the viewport.
const HeroDashboard = dynamic(
  () =>
    import("@/app/(marketing)/_components/HeroDashboard").then(
      (m) => m.HeroDashboard,
    ),
  { ssr: false },
);

/**
 * The upload ask at the end of the home page and every blog page: the shared
 * ink band, with the demo dashboard rising from its bottom edge.
 */
export function UploadCtaBand({
  label,
  title,
  medium,
  campaign,
  className,
}: {
  label: string;
  title: string;
  /** UTM medium and campaign for both links. */
  medium: string;
  campaign: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: "800px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <CtaSplit
      className={className}
      label={label}
      title={title}
      lead={
        <>
          Upload your <AppName app="tinder" /> or <AppName app="hinge" /> export
          and see every swipe, match and message as charts, next to 12,000+ real
          profiles.
        </>
      }
      actions={
        <>
          <Link
            href={withInternalUtm("/upload", {
              medium,
              campaign,
              content: "Upload your data",
            })}
            className={marketingButton({ variant: "primary", size: "lg" })}
          >
            Upload your data
          </Link>
          <Link
            href={withInternalUtm("/how-to-request-your-data", {
              medium,
              campaign,
              content: "How to get your data",
            })}
            className={marketingButton({ variant: "ink", size: "lg" })}
          >
            How to get your data
          </Link>
        </>
      }
      bleed
      visual={
        // The dashboard is drawn at desktop size and scaled down, so it
        // only shows where the band has room for it.
        <div
          ref={ref}
          aria-label="The SwipeStats dashboard with the demo profile"
          className="relative h-[440px] w-full overflow-hidden rounded-tl-2xl max-lg:hidden"
        >
          <div className="absolute top-0 left-0 w-[1120px] origin-top-left scale-[0.62]">
            {near && <HeroDashboard />}
          </div>
        </div>
      }
    />
  );
}
