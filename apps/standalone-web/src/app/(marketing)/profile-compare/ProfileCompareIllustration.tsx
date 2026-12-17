import Image from "next/image";
import {
  GripVertical,
  Layers,
  List,
  MessageSquareText,
  Plus,
  Sparkles,
} from "lucide-react";

import { cn } from "@/components/ui/lib/utils";

/**
 * Hero illustration of the Profile Compare editor: each profile version is a
 * column with Stack/Flow tabs, a preview, and square photo and prompt tiles
 * that are dragged to reorder. Static on purpose; the real editor lives in
 * /app/profile-compare. Demo photos have faces blurred in the files.
 */

const PHOTOS = {
  sunset: {
    src: "/demo/profile-photo-1.jpg",
    alt: "At sunset by the water, face blurred",
  },
  marina: {
    src: "/demo/profile-photo-2.jpg",
    alt: "At a marina, face blurred",
  },
  portrait: {
    src: "/demo/profile-photo-3.jpg",
    alt: "Portrait in New York, face blurred",
  },
  dog: { src: "/demo/profile-photo-4.jpg", alt: "With a dog, face blurred" },
  group: {
    src: "/demo/profile-photo-5.jpg",
    alt: "A group of six friends on a beach, faces blurred",
  },
} as const;

type Photo = (typeof PHOTOS)[keyof typeof PHOTOS];

const VERSIONS = [
  {
    name: "Version A",
    note: "Today",
    active: false,
    photos: [PHOTOS.group, PHOTOS.sunset, PHOTOS.marina, PHOTOS.portrait],
    prompt: "I'm looking for",
    answer: "Someone who is up for anything.",
  },
  {
    name: "Version B",
    note: "New draft",
    active: true,
    photos: [PHOTOS.portrait, PHOTOS.sunset, PHOTOS.marina, PHOTOS.dog],
    prompt: "Together we could",
    answer: "Find the best cinnamon bun in Oslo.",
  },
] as const;

type Version = (typeof VERSIONS)[number];

function ViewTabs() {
  return (
    <div
      aria-hidden
      className="bg-muted text-muted-foreground grid h-7 grid-cols-2 rounded-lg p-0.5 text-[11px] font-medium"
    >
      <span className="bg-background text-foreground flex items-center justify-center gap-1 rounded-md shadow-xs">
        <Layers className="size-3" />
        Stack
      </span>
      <span className="flex items-center justify-center gap-1">
        <List className="size-3" />
        Flow
      </span>
    </div>
  );
}

function PhotoTile({ photo }: { photo: Photo }) {
  return (
    <div className="relative aspect-square overflow-hidden rounded-md">
      <Image
        src={photo.src}
        alt={photo.alt}
        fill
        sizes="(min-width: 1024px) 90px, 28vw"
        className="object-cover"
      />
      <span className="absolute top-1 right-1 hidden rounded bg-black/45 p-0.5 text-white sm:block">
        <GripVertical className="size-3" aria-hidden />
      </span>
    </div>
  );
}

function VersionColumn({ version }: { version: Version }) {
  const [opener, ...rest] = version.photos;
  return (
    <figure
      className={cn(
        "bg-background m-0 flex min-w-0 flex-col gap-3 rounded-2xl border p-2.5 sm:p-3.5",
        version.active && "border-primary/60",
      )}
    >
      <figcaption className="flex min-w-0 items-baseline justify-between gap-2">
        <span className="truncate text-sm font-semibold">{version.name}</span>
        <span
          className={cn(
            "ss-mono shrink-0 text-[10px] uppercase",
            version.active ? "text-primary" : "text-muted-foreground",
          )}
        >
          {version.note}
        </span>
      </figcaption>
      <ViewTabs />

      <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-black">
        <Image
          src={opener.src}
          alt={opener.alt}
          fill
          priority={version.active}
          sizes="(min-width: 1024px) 280px, 45vw"
          className="object-cover"
        />
        <div className="absolute inset-x-2 top-2 flex gap-1" aria-hidden>
          {version.photos.map((photo, i) => (
            <span
              key={photo.src}
              className={cn(
                "h-0.5 flex-1 rounded-full",
                i === 0 ? "bg-white" : "bg-white/35",
              )}
            />
          ))}
        </div>
        <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 to-transparent px-3 pt-8 pb-2.5 text-white">
          <p className="text-base font-bold tracking-tight sm:text-lg">
            Jonas, 33
          </p>
        </div>
      </div>

      {version.active ? (
        <div className="border-primary/30 bg-primary/5 flex items-center gap-2 rounded-lg border px-2.5 py-2">
          <Sparkles className="text-primary size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 truncate text-[11px] font-semibold">
            Roast this profile
          </span>
          <span className="ss-mono text-primary ml-auto hidden shrink-0 text-[9px] uppercase sm:inline">
            Plus
          </span>
        </div>
      ) : (
        <div className="h-[34px]" aria-hidden />
      )}

      <div className="grid grid-cols-3 gap-1.5">
        {rest.map((photo) => (
          <PhotoTile key={photo.src} photo={photo} />
        ))}
        <div className="bg-card flex aspect-square min-w-0 flex-col items-center justify-center overflow-hidden rounded-md border sm:items-stretch sm:justify-start sm:p-2">
          <MessageSquareText
            className="text-muted-foreground size-4 sm:hidden"
            aria-hidden
          />
          <div className="hidden min-w-0 sm:block">
            <p className="text-muted-foreground line-clamp-1 text-[10px] leading-tight font-medium">
              {version.prompt}
            </p>
            <p className="mt-0.5 line-clamp-3 text-[10.5px] leading-tight font-semibold">
              {version.answer}
            </p>
          </div>
          <span className="sr-only sm:hidden">
            {version.prompt}: {version.answer}
          </span>
        </div>
        <div
          aria-hidden
          className="border-muted-foreground/30 text-muted-foreground flex aspect-square items-center justify-center rounded-md border border-dashed"
        >
          <Plus className="size-4" />
        </div>
      </div>
    </figure>
  );
}

export function ProfileCompareIllustration() {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="bg-muted/50 min-w-0 rounded-3xl border p-2.5 sm:p-4">
        <div className="flex items-center justify-between gap-3 px-1 pb-3 sm:pb-4">
          <p className="ss-label">Profile Compare</p>
          <span className="ss-chip ss-mono bg-background h-6 text-[11px]">
            2 versions
          </span>
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-2.5 sm:gap-4">
          {VERSIONS.map((version) => (
            <VersionColumn key={version.name} version={version} />
          ))}
        </div>
      </div>
      <p className="ss-mono text-muted-foreground m-0 text-center text-xs">
        Illustration. In the editor, each version is a column and tiles drag to
        reorder.
      </p>
    </div>
  );
}
