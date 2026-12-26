"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";

import type { ViewColumn } from "./view-column";
import { cropStyle } from "@/lib/photo-crop";

type ContentItem = ViewColumn["content"][number];

/** iPhone Pro Max proportions: 440 wide, 956 tall, never taller than the view. */
export const PHONE_FRAME =
  "h-[min(956px,calc(100dvh-14rem))] w-full max-w-[440px] rounded-[28px] border bg-card";

export function PhoneFrame({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        PHONE_FRAME,
        // Phones hide the scrollbar; here it would cut the frame's corner.
        "overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
    >
      {children}
    </div>
  );
}

interface PhonePreviewProps {
  column: ViewColumn;
  bio?: string;
  profileName?: string;
  age?: number;
  heightCm?: number;
  city?: string;
  interests?: string[];
  onAddPhotos?: () => void;
}

const LABEL =
  "text-muted-foreground font-mono text-[10px] font-medium tracking-[0.08em] uppercase";

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="bg-muted/60 space-y-2 rounded-xl p-3.5">
      <p className={LABEL}>{label}</p>
      {children}
    </div>
  );
}

function photosOf(column: ViewColumn) {
  return column.content.filter(
    (c): c is ContentItem & { attachment: { url: string } } =>
      c.type === "photo" && !!c.attachment,
  );
}

function NoPhotos({ onAddPhotos }: { onAddPhotos?: () => void }) {
  return (
    <div className="bg-muted/60 flex aspect-[2/3] flex-col items-center justify-center gap-3 rounded-2xl">
      <Button size="sm" onClick={onAddPhotos}>
        <Plus className="size-4" />
        Add photos
      </Button>
    </div>
  );
}

/**
 * Tinder: one photo card you tap through, then bio, interests and prompts
 * below it, the way the app scrolls.
 */
export function PhoneStack({
  column,
  bio,
  profileName,
  age,
  heightCm,
  city,
  interests = [],
  onAddPhotos,
}: PhonePreviewProps) {
  const photos = photosOf(column);
  const prompts = column.content.filter((c) => c.type === "prompt");
  const [index, setIndex] = useState(0);
  const current = photos[Math.min(index, photos.length - 1)];
  const chips = [city, heightCm ? `${heightCm} cm` : null].filter(Boolean);

  return (
    <PhoneFrame>
      <div className="space-y-2 p-2">
        {current ? (
          <div className="relative aspect-[2/3] overflow-hidden rounded-2xl bg-black">
            <Image
              src={current.attachment.url}
              alt={current.caption || `Photo ${index + 1}`}
              fill
              sizes="440px"
              className="object-cover"
              style={cropStyle(current.crop)}
            />
            <div className="absolute inset-x-2 top-2 flex gap-1">
              {photos.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  aria-label={`Photo ${i + 1}`}
                  onClick={() => setIndex(i)}
                  className={cn(
                    "h-1 flex-1 rounded-full",
                    i === index ? "bg-white" : "bg-white/40",
                  )}
                />
              ))}
            </div>
            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous photo"
                  disabled={index === 0}
                  onClick={() => setIndex((i) => Math.max(0, i - 1))}
                  className="absolute top-1/2 left-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white disabled:opacity-0"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next photo"
                  disabled={index === photos.length - 1}
                  onClick={() =>
                    setIndex((i) => Math.min(photos.length - 1, i + 1))
                  }
                  className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white disabled:opacity-0"
                >
                  <ChevronRight className="size-4" />
                </button>
              </>
            )}
            <div className="absolute inset-x-0 bottom-0 space-y-2 bg-linear-to-t from-black/80 via-black/40 to-transparent p-4 pt-16 text-white">
              <p className="text-[28px] leading-none font-bold tracking-[-0.02em]">
                {profileName || "Your name"}
                {age ? <span className="ml-2 font-normal">{age}</span> : null}
              </p>
              {chips.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {chips.map((chip) => (
                    <span
                      key={chip}
                      className="rounded-full border border-white/40 bg-white/15 px-2.5 py-0.5 text-xs backdrop-blur-sm"
                    >
                      {chip}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <NoPhotos onAddPhotos={onAddPhotos} />
        )}

        {bio && (
          <Section label="About me">
            <p className="text-sm leading-relaxed">{bio}</p>
          </Section>
        )}

        {interests.length > 0 && (
          <Section label="Interests">
            <div className="flex flex-wrap gap-1.5">
              {interests.map((interest) => (
                <span
                  key={interest}
                  className="bg-background rounded-full border px-2.5 py-1 text-xs"
                >
                  {interest}
                </span>
              ))}
            </div>
          </Section>
        )}

        {prompts.map((p) => (
          <Section key={p.id} label={p.prompt ?? ""}>
            <p className="text-[15px] leading-snug font-semibold">{p.answer}</p>
          </Section>
        ))}
      </div>
    </PhoneFrame>
  );
}

/**
 * Hinge's own rhythm: photo, basics, prompt, two photos, prompt, two photos,
 * prompt, photo. Whatever is left over follows in stored order.
 */
const HINGE_PATTERN = [
  "photo",
  "basics",
  "prompt",
  "photo",
  "photo",
  "prompt",
  "photo",
  "photo",
  "prompt",
  "photo",
] as const;

export function PhoneFlow({
  column,
  profileName,
  age,
  heightCm,
  city,
  onAddPhotos,
}: PhonePreviewProps) {
  const photos = photosOf(column);
  const prompts = column.content.filter((c) => c.type === "prompt");
  const basics = [
    age ? String(age) : null,
    heightCm ? `${heightCm} cm` : null,
    city,
  ].filter(Boolean);

  type Block =
    | { kind: "photo"; item: (typeof photos)[number] }
    | { kind: "prompt"; item: ContentItem }
    | { kind: "basics" };
  const blocks: Block[] = [];
  let pi = 0;
  let qi = 0;
  for (const slot of HINGE_PATTERN) {
    if (slot === "basics") {
      if (basics.length > 0) blocks.push({ kind: "basics" });
    } else if (slot === "photo") {
      const item = photos[pi++];
      if (item) blocks.push({ kind: "photo", item });
    } else {
      const item = prompts[qi++];
      if (item) blocks.push({ kind: "prompt", item });
    }
  }
  for (const item of photos.slice(pi)) blocks.push({ kind: "photo", item });
  for (const item of prompts.slice(qi)) blocks.push({ kind: "prompt", item });

  return (
    <PhoneFrame>
      <div className="space-y-2 p-3">
        <p className="px-1 pt-1 text-xl font-bold tracking-[-0.01em]">
          {profileName || "Your name"}
        </p>
        {photos.length === 0 && <NoPhotos onAddPhotos={onAddPhotos} />}
        {blocks.map((block, i) => {
          if (block.kind === "basics") {
            return (
              <div key="basics" className="flex flex-wrap gap-1.5 py-1">
                {basics.map((b) => (
                  <span
                    key={b}
                    className="rounded-full border px-2.5 py-1 text-xs"
                  >
                    {b}
                  </span>
                ))}
              </div>
            );
          }
          if (block.kind === "photo") {
            return (
              <div
                key={block.item.id}
                className="relative aspect-[4/5] overflow-hidden rounded-xl bg-black"
              >
                <Image
                  src={block.item.attachment.url}
                  alt={block.item.caption || `Photo ${i + 1}`}
                  fill
                  sizes="440px"
                  className="object-cover"
                  style={cropStyle(block.item.crop)}
                />
              </div>
            );
          }
          return (
            <div key={block.item.id} className="bg-muted/60 rounded-xl p-4">
              <p className="text-xs font-medium">{block.item.prompt}</p>
              <p className="mt-2 text-[19px] leading-snug font-bold tracking-[-0.01em]">
                {block.item.answer}
              </p>
            </div>
          );
        })}
      </div>
    </PhoneFrame>
  );
}
