"use client";

import { useState, type ReactNode } from "react";

import { cn } from "@/components/ui/lib/utils";

export const kicker =
  "text-muted-foreground font-mono text-[10.5px] font-medium tracking-[0.07em] uppercase";

export function Row({
  icon,
  title,
  detail,
  value,
  sent,
}: {
  icon: ReactNode;
  title: string;
  detail?: string;
  value?: string;
  sent?: boolean;
}) {
  return (
    <li className="flex items-start gap-3 py-2.5 [&+&]:border-t">
      <span
        className={cn(
          "mt-0.5 shrink-0 [&>svg]:size-4",
          sent ? "text-green-600" : "text-muted-foreground",
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block text-sm",
            sent ? "font-semibold" : "text-foreground",
          )}
        >
          {title}
        </span>
        {detail && (
          <span className="text-muted-foreground block text-[13px] leading-5">
            {detail}
          </span>
        )}
      </span>
      {value && (
        <span className="text-muted-foreground font-mono text-xs">{value}</span>
      )}
    </li>
  );
}

/** Up to three photos with a count of the rest. Blurred with CSS unless `blurred` says the files already are. */
export function PhotoStrip({
  urls,
  onBroken,
  blurred,
}: {
  urls: { url: string; alt?: string }[];
  onBroken: (url: string) => void;
  /** Face-blurred copies made in this browser, by photo URL. */
  blurred?: ReadonlyMap<string, string>;
}) {
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const shown = urls.filter((p) => !failed.has(p.url)).slice(0, 3);
  if (shown.length === 0) return null;
  const more = urls.length - failed.size - shown.length;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-3 gap-1.5">
        {shown.map((photo, i) => (
          <div
            key={photo.url}
            className="aspect-[4/5] overflow-hidden rounded-[10px] bg-gray-100 dark:bg-white/5"
          >
            {/* The face-blurred copy once it is made; until then the remote
                photo, blurred with CSS. onError drops broken ones. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={blurred?.get(photo.url) ?? photo.url}
              alt={photo.alt ?? `Photo ${i + 1}, blurred`}
              className={cn(
                "size-full object-cover",
                !blurred?.has(photo.url) && "scale-110 blur-md",
              )}
              loading="lazy"
              onError={() => {
                setFailed((prev) => new Set(prev).add(photo.url));
                onBroken(photo.url);
              }}
            />
          </div>
        ))}
      </div>
      {more > 0 && (
        <p className="text-muted-foreground font-mono text-[11px]">
          +{more} more photo{more === 1 ? "" : "s"}
        </p>
      )}
    </div>
  );
}
