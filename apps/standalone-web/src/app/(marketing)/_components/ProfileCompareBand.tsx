import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { withInternalUtm } from "@/lib/cta-links";
import { SWIPE_RANK_LIVE } from "@/lib/swipe-rank/launch";
import { cn } from "@/components/ui/lib/utils";
import { marketingButton } from "./marketing-ui";

// Demo man's photos, faces already blurred in the files.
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
    tag: "A · today",
    active: false,
    position: "min-[1180px]:left-[270px]",
    photos: [PHOTOS.group, PHOTOS.sunset, PHOTOS.marina, PHOTOS.portrait],
    prompt: "I'm looking for",
    answer: "Someone who is up for anything.",
  },
  {
    tag: "B · new draft",
    active: true,
    position: "min-[1180px]:left-[590px]",
    photos: [PHOTOS.portrait, PHOTOS.sunset, PHOTOS.marina, PHOTOS.dog],
    prompt: "Together we could",
    answer: "Find the best cinnamon bun in Oslo. Fourteen tried so far.",
  },
] as const;

const NOTES = [
  {
    key: "A · 01",
    title: "Don't open with a group.",
    body: "Six people, one of them you. A match has to guess which.",
    position:
      "min-[1180px]:left-[10px] min-[1180px]:top-[120px] min-[1180px]:text-right",
  },
  {
    key: "A · 02",
    title: "A prompt that's hard to answer.",
    body: "“Up for anything” gives no place to start.",
    position:
      "min-[1180px]:left-[10px] min-[1180px]:top-[490px] min-[1180px]:text-right",
  },
  {
    key: "B · 01",
    title: "A clear face first.",
    body: "The portrait moved from fourth to first.",
    position: "min-[1180px]:left-[890px] min-[1180px]:top-[120px]",
  },
  {
    key: "B · 02",
    title: "A plan to say yes to.",
    body: "One concrete idea beats an open invitation.",
    position: "min-[1180px]:left-[890px] min-[1180px]:top-[490px]",
  },
] as const;

// Leader lines from each note to the photo or prompt it is about, in the
// 1120 × 660 stage used at wide widths.
const LEADERS = [
  { points: "238,148 286,148 336,214", dot: [336, 214] },
  { points: "238,518 268,518 291,544", dot: [291, 544] },
  { points: "882,148 834,148 790,214", dot: [790, 214] },
  { points: "882,518 852,518 829,544", dot: [829, 544] },
] as const;

function PhotoImg({ photo, className }: { photo: Photo; className?: string }) {
  return (
    <Image
      src={photo.src}
      alt={photo.alt}
      width={448}
      height={560}
      sizes="244px"
      className={cn("block aspect-[4/5] w-full object-cover", className)}
    />
  );
}

function ProfilePhone({ version }: { version: (typeof VERSIONS)[number] }) {
  const [opener, ...rest] = version.photos;
  return (
    <figure
      className={cn(
        "m-0 flex flex-col items-center gap-3.5 min-[1180px]:absolute min-[1180px]:top-10",
        version.position,
      )}
    >
      <figcaption
        className={cn(
          "rounded-full border px-[11px] py-[7px] font-mono text-xs leading-none",
          version.active
            ? "border-primary bg-primary text-white"
            : "bg-background text-muted-foreground",
        )}
      >
        {version.tag}
      </figcaption>
      <div className="w-[260px] rounded-[40px] bg-[#0c0c10] p-2 shadow-[0_30px_60px_-24px_oklch(0_0_0/0.35)] ring-1 ring-white/10">
        <div className="bg-background text-foreground flex flex-col overflow-hidden rounded-[32px]">
          <div className="relative">
            <PhotoImg photo={opener} />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pt-9 pb-3 text-white">
              <p className="text-xl font-bold tracking-tight">Kristian, 33</p>
              <p className="mt-1 font-mono text-[11px] opacity-85">
                Product designer · 4 km away
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-2.5 p-3 pb-4">
            <div className="grid grid-cols-3 gap-1">
              {rest.map((photo) => (
                <PhotoImg
                  key={photo.src}
                  photo={photo}
                  className="rounded-md"
                />
              ))}
            </div>
            <div className="flex flex-col gap-1 rounded-xl border px-3 py-2.5">
              <p className="text-muted-foreground font-mono text-[10px] tracking-[0.06em] uppercase">
                {version.prompt}
              </p>
              <p className="text-sm leading-snug font-semibold">
                {version.answer}
              </p>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}

export function ProfileCompareBand() {
  return (
    <section className="relative overflow-hidden py-28 max-[720px]:py-16">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(var(--border)_1px,transparent_1px)] [mask-image:linear-gradient(to_bottom,transparent,black_25%,black_75%,transparent)] bg-[size:24px_24px]"
      />
      <div className="ss-wrap relative flex flex-col gap-14">
        <div className="flex max-w-[780px] flex-col items-start gap-5">
          <p className="ss-label ss-label-rose">Profile Compare</p>
          <h2 className="ss-title">
            Same photos. A different first impression.
          </h2>
          <p className="ss-body max-w-[620px]">
            Hold two versions of your profile side by side, the way a match sees
            them. Reorder your photos, rewrite a prompt, ask for a roast, and
            keep the version that sounds like you.
          </p>
          <Link
            href={withInternalUtm("/profile-compare", {
              medium: "homepage_profile_compare",
              campaign: "profile_compare",
              content: "compare",
            })}
            className={marketingButton({ variant: "primary", size: "lg" })}
          >
            Compare profiles
          </Link>
        </div>

        <div className="relative mx-auto grid w-full max-w-[720px] grid-cols-1 gap-14 min-[1180px]:block min-[1180px]:h-[660px] min-[1180px]:w-[1120px] min-[1180px]:max-w-none sm:grid-cols-2 sm:gap-8">
          <svg
            aria-hidden="true"
            viewBox="0 0 1120 660"
            fill="none"
            className="text-muted-foreground pointer-events-none absolute inset-0 hidden h-full w-full min-[1180px]:block"
          >
            {LEADERS.map((leader) => (
              <g key={leader.points}>
                <polyline
                  points={leader.points}
                  stroke="currentColor"
                  strokeOpacity={0.55}
                  strokeWidth={1}
                />
                <circle
                  cx={leader.dot[0]}
                  cy={leader.dot[1]}
                  r={5}
                  className="fill-primary stroke-background"
                  strokeWidth={2}
                />
              </g>
            ))}
          </svg>
          {VERSIONS.map((version) => (
            <div
              key={version.tag}
              className="flex flex-col items-center gap-8 min-[1180px]:contents"
            >
              <ProfilePhone version={version} />
              <ul className="flex w-full max-w-[300px] flex-col gap-5 min-[1180px]:contents">
                {NOTES.filter((note) =>
                  note.key.startsWith(version.tag.charAt(0)),
                ).map((note) => (
                  <li
                    key={note.key}
                    className={cn(
                      "flex flex-col gap-1.5 min-[1180px]:absolute min-[1180px]:w-[220px]",
                      note.position,
                    )}
                  >
                    <p className="text-primary font-mono text-[11px] leading-none tracking-[0.06em] uppercase">
                      {note.key}
                    </p>
                    <p className="text-base leading-snug font-semibold tracking-tight">
                      {note.title}
                    </p>
                    <p className="text-muted-foreground text-sm leading-relaxed">
                      {note.body}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {SWIPE_RANK_LIVE && (
          <div className="border-border bg-card/80 flex flex-col gap-5 rounded-[20px] border p-6 backdrop-blur-sm sm:p-8 md:flex-row md:items-center md:justify-between md:gap-10">
            <div className="flex max-w-[640px] flex-col items-start gap-3">
              <span className="ss-mono bg-primary/10 text-primary rounded-full px-2.5 py-1 text-[11px] uppercase">
                SwipeRank
              </span>
              <h3 className="text-[22px] leading-tight font-semibold tracking-[-0.02em]">
                Or learn from the top profiles.
              </h3>
              <p className="ss-body">
                SwipeRank ranks 12,000+ profiles by match rate. Open the ones at
                the top and see which photo they lead with and what their
                prompts say.
              </p>
            </div>
            <Link
              href={withInternalUtm("/leaderboard", {
                medium: "homepage_profile_compare",
                campaign: "swipe_rank",
                content: "top_profiles",
              })}
              className={cn(
                marketingButton({ variant: "ghost", size: "lg" }),
                "self-start md:self-auto",
              )}
            >
              See top profiles
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
