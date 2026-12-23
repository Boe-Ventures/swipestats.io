import Image from "next/image";
import { Check, Plus, UserRound } from "lucide-react";

import { AppLogo } from "@/components/AppLogo";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";
import { CtaSplit } from "../_components/CtaSplit";

/*
 * A port of the canvas board "B · SwipeRank marketing page (public)"
 * (SwipeRankMarketing.dc.html). It sells the feature in general: every number
 * on it belongs to one demo profile, labelled as such, so the page reads the
 * same whatever size this month's field is. Live ranks live in the app.
 */

const UPLOAD_HREF = "/upload/tinder?source=swiperank_landing";
const PROFILE_COMPARE_HREF = "/profile-compare";
const PHOTO = "/images/swiperank/demo";

const n = (value: number) => value.toLocaleString("en-US");

/* ------------------------------------------------------------ demo data */

type Into = "men" | "women";

interface DemoRow {
  who: string;
  place: string;
  into: Into;
  matches: number;
  rightSwipes: number;
  photo: string | null;
}

/** The demo board's top rows. */
const TOP: DemoRow[] = [
  {
    who: "Woman, 27",
    place: "Oslo",
    into: "men",
    matches: 253,
    rightSwipes: 412,
    photo: `${PHOTO}/woman-oslo.jpg`,
  },
  {
    who: "Woman, 31",
    place: "Berlin",
    into: "men",
    matches: 159,
    rightSwipes: 288,
    photo: `${PHOTO}/woman-berlin.jpg`,
  },
  {
    who: "Man, 29",
    place: "London",
    into: "men",
    matches: 259,
    rightSwipes: 530,
    photo: `${PHOTO}/man-london.jpg`,
  },
  {
    who: "Woman, 24",
    place: "Austin",
    into: "women",
    matches: 170,
    rightSwipes: 361,
    photo: `${PHOTO}/woman-austin.jpg`,
  },
  {
    who: "Woman, 35",
    place: "Madrid",
    into: "men",
    matches: 100,
    rightSwipes: 219,
    photo: `${PHOTO}/woman-madrid.jpg`,
  },
  {
    who: "Man, 26",
    place: "Toronto",
    into: "men",
    matches: 214,
    rightSwipes: 486,
    photo: null,
  },
];

/** The demo profile: "you" on every illustration. */
const YOU: DemoRow = {
  who: "Man, 33",
  place: "Oslo",
  into: "women",
  matches: 412,
  rightSwipes: 1925,
  photo: `${PHOTO}/you.jpg`,
};

const rateOf = (row: DemoRow) => row.matches / row.rightSwipes;
const BEST = rateOf(TOP[0]!);
const pct = (rate: number) => `${(rate * 100).toFixed(1)}%`;

const CELLS = [
  { k: "Your rank", v: "#96", d: "of 486 · Top 20%" },
  { k: "Match rate", v: "21.4%", d: "412 m / 1,925 rs", rose: true },
  { k: "Among your peers", v: "#58", d: "of 312 · men into women" },
  { k: "Since October", v: "+2", d: "points · was #104 of 471" },
];

/** Top share by month for the demo profile, oldest first. */
const MONTHS: [string, number][] = [
  ["Jun", 31],
  ["Jul", 28],
  ["Aug", 24],
  ["Sep", 26],
  ["Oct", 22],
  ["Nov", 20],
];

/** Profiles per match-rate band in the demo field; "you" sit in band 5. */
const FIELD = [17, 75, 103, 90, 66, 45, 31, 20, 13, 9, 6, 4, 3, 2, 1, 1];
const FIELD_YOU = 5;

const STEPS = [
  {
    n: "1",
    title: "Upload your Tinder export",
    body: "Request it from Tinder, then drop the file here. Your name, email and phone number are removed in your browser before anything uploads.",
  },
  {
    n: "m ÷ rs",
    title: "One number per season",
    body: "Matches divided by right swipes, counted inside each month, quarter and year you were active.",
  },
  {
    n: "The 1st",
    title: "Ranks publish when a season closes",
    body: "Each season closes and publishes on the 1st. A published rank stays as it is.",
  },
];

const FAQ = [
  {
    q: "Who gets ranked?",
    a: "Anyone with enough activity in a season: 100 right swipes and 5 active days for a month, 250 and 15 for a quarter, 500 and 40 for a year.",
  },
  {
    q: "What's on the public board?",
    a: "Rank, age, city, who you're into, match rate, and match and right swipe counts. Photos only if you share them, with every face blurred. No names, no messages.",
  },
  {
    q: "Why do some rates pass 100%?",
    a: "Tinder records a match in the season it happens. A match from a swipe last month still counts this month.",
  },
  {
    q: "Does it cost anything?",
    a: "Your own rank and the top of the board are free. Sign in to see the full board, your peers and your history.",
  },
  {
    q: "What about Hinge?",
    a: "SwipeRank is Tinder only for now. Hinge exports don't count right swipes the same way.",
  },
];

/* ------------------------------------------------------------ pieces */

function Avatar({ photo, size }: { photo: string | null; size: number }) {
  if (!photo) {
    return (
      <div
        className="bg-muted text-muted-foreground grid flex-none place-items-center rounded-full"
        style={{ width: size, height: size }}
        title="No photos shared"
      >
        <UserRound className="size-[17px]" aria-hidden />
      </div>
    );
  }
  return (
    <div
      className="bg-muted relative flex-none overflow-hidden rounded-full"
      style={{ width: size, height: size }}
    >
      <Image
        src={photo}
        alt="Face-blurred photo"
        fill
        sizes={`${size}px`}
        className="object-cover object-[50%_30%]"
      />
    </div>
  );
}

const ROW =
  "grid min-h-[58px] grid-cols-[52px_minmax(0,1fr)_84px_170px] items-center gap-3 border-t px-4 py-[9px]";

function BoardRow({
  rank,
  row,
  you = false,
  first = false,
}: {
  rank: number;
  row: DemoRow;
  you?: boolean;
  first?: boolean;
}) {
  const rate = rateOf(row);
  return (
    <div
      className={cn(
        ROW,
        first && "border-t-0",
        you &&
          "bg-[color-mix(in_oklch,var(--primary)_7%,var(--background))] shadow-[inset_3px_0_0_var(--primary)]",
      )}
    >
      <span className="ss-num pl-1 text-[17px]">{n(rank)}</span>
      <div className="flex min-w-0 items-center gap-3">
        <Avatar photo={row.photo} size={38} />
        <div className="min-w-0">
          <p
            className={cn(
              "m-0 truncate text-sm",
              you ? "font-bold" : "font-semibold",
            )}
          >
            {you && "You · "}
            {row.who} · {row.place}
          </p>
          <p
            className={cn(
              "ss-mono m-0 mt-0.5 text-[11px]",
              you ? "text-primary" : "text-muted-foreground",
            )}
          >
            {n(row.matches)} m / {n(row.rightSwipes)} rs
          </p>
        </div>
      </div>
      <span className="text-muted-foreground text-[13px]">
        {row.into === "men" ? "Men" : "Women"}
      </span>
      <div className="flex flex-col gap-1.5">
        <span className={cn("ss-num text-[17px]", you && "text-primary")}>
          {pct(rate)}
        </span>
        <div className="bg-muted h-[5px] overflow-hidden rounded-full">
          <i
            className="bg-primary block h-full rounded-full"
            style={{ width: `${Math.round((rate / BEST) * 100)}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function FieldBars({ ink = false, height }: { ink?: boolean; height: number }) {
  const max = Math.max(...FIELD);
  return (
    <div className="flex items-end gap-[3px]" style={{ height }}>
      {FIELD.map((count, i) => (
        <i
          key={i}
          className={cn(
            "flex-1 rounded-t-[2px]",
            i === FIELD_YOU
              ? "bg-primary"
              : ink
                ? "bg-ink-muted-foreground opacity-40"
                : "bg-muted-foreground opacity-35",
          )}
          style={{ height: `${Math.max(4, Math.round((count / max) * 100))}%` }}
        />
      ))}
    </div>
  );
}

function Bar({ width, className }: { width: string; className?: string }) {
  return (
    <div className={cn("bg-muted overflow-hidden rounded-full", className)}>
      <i className="bg-primary block h-full rounded-full" style={{ width }} />
    </div>
  );
}

/* ------------------------------------------------------------ sections */

function Hero() {
  return (
    <section className="overflow-x-clip pt-[72px] pb-24 max-[720px]:pt-12 max-[720px]:pb-16">
      <div className="ss-wrap flex flex-col gap-12 lg:flex-row lg:items-center">
        <div className="flex max-w-[500px] min-w-0 flex-col gap-7 lg:flex-[1_1_440px]">
          <p className="ss-label ss-label-rose">SwipeRank</p>
          <h1 className="ss-display text-[clamp(48px,5.4vw,80px)]">
            See how you stack up.
          </h1>
          <p className="ss-lede m-0">
            SwipeRank puts your Tinder match rate next to everyone else&apos;s,
            for every month, quarter and year you swiped. One export, no name
            attached.
          </p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href={UPLOAD_HREF} size="lg">
              Find my SwipeRank
            </ButtonLink>
            <ButtonLink href="#how-it-works" size="lg" variant="outline">
              How it works
            </ButtonLink>
          </div>
          <ul className="ss-mono text-muted-foreground m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0 text-[13px]">
            {["Free to upload", "Anonymous", "New ranks every month"].map(
              (item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <Check className="size-3.5" aria-hidden />
                  {item}
                </li>
              ),
            )}
          </ul>
        </div>

        {/* On wide screens the demo window runs off the right edge. */}
        <div className="min-w-0 lg:flex-[1_1_640px]">
          <div className="lg:-mr-[40vw] lg:w-[1100px]">
            <AppFrame />
          </div>
        </div>
      </div>
    </section>
  );
}

function AppFrame() {
  return (
    <div className="bg-background w-[1216px] max-w-full overflow-hidden rounded-2xl border shadow-[0_1px_2px_oklch(0_0_0/.06),0_24px_64px_-16px_oklch(0_0_0/.22)]">
      <div className="flex items-center gap-3 border-b px-3.5 py-2.5">
        <span className="flex gap-1.5" aria-hidden>
          <i className="size-2.5 rounded-full bg-[#ff5f57]" />
          <i className="size-2.5 rounded-full bg-[#febc2e]" />
          <i className="size-2.5 rounded-full bg-[#28c840]" />
        </span>
        <span className="ss-mono text-muted-foreground flex-1 text-center text-xs">
          swipestats.io/app/swipe-rank
        </span>
        <span className="w-12" />
      </div>
      <div className="flex flex-col gap-[22px] bg-[color-mix(in_oklch,var(--muted)_40%,var(--background))] p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <div className="flex flex-col gap-2.5">
            <p className="ss-label m-0 flex items-center gap-2 text-[11px]">
              <AppLogo app="tinder" />
              SwipeRank · Tinder · November 2026
            </p>
            <p className="m-0 text-[28px] leading-[34px] font-extrabold tracking-[-0.03em]">
              You&apos;re in the top 20% for November 2026, up from 22% in
              October.
            </p>
          </div>
          <div
            className="inline-flex gap-0.5 rounded-full border p-[3px]"
            aria-hidden
          >
            {["Month", "Quarter", "Year"].map((label, i) => (
              <span
                key={label}
                className={cn(
                  "text-muted-foreground rounded-full px-3 py-2 text-[13px] leading-none font-medium",
                  i === 0 && "bg-foreground text-background",
                )}
              >
                {label}
              </span>
            ))}
          </div>
        </div>
        <div className="ss-cells grid-cols-[repeat(auto-fit,minmax(200px,1fr))]">
          {CELLS.map((cell) => (
            <div key={cell.k} className="flex flex-col gap-1.5 px-5 py-[18px]">
              <p className="ss-label m-0 text-[11px]">{cell.k}</p>
              <p
                className={cn(
                  "ss-num m-0 text-[32px]",
                  cell.rose && "text-primary",
                )}
              >
                {cell.v}
              </p>
              <p className="ss-mono text-muted-foreground m-0 text-xs">
                {cell.d}
              </p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-start gap-[22px]">
          <div className="min-w-0 flex-[999_1_560px]">
            <div className="flex gap-1 overflow-x-auto" aria-hidden>
              {["Top of the board", "Around you", "Your peers"].map(
                (label, i) => (
                  <span
                    key={label}
                    className={cn(
                      "text-muted-foreground px-3 py-3.5 text-[13px] leading-none font-medium whitespace-nowrap",
                      i === 0 &&
                        "text-foreground shadow-[inset_0_-2px_0_var(--primary)]",
                    )}
                  >
                    {label}
                  </span>
                ),
              )}
            </div>
            <div
              className="bg-background overflow-x-auto rounded-[14px] border"
              role="img"
              aria-label="The top four rows of the November board, then your row pinned at rank 96 with a 21.4% match rate."
            >
              <div className="min-w-[520px]">
                {TOP.slice(0, 4).map((row, i) => (
                  <BoardRow
                    key={row.who + row.place}
                    rank={i + 1}
                    row={row}
                    first={i === 0}
                  />
                ))}
                <div className="ss-mono bg-muted text-muted-foreground border-t px-[18px] py-[9px] text-xs">
                  91 more · your row is pinned
                </div>
                <BoardRow rank={96} row={YOU} you />
              </div>
            </div>
          </div>
          <div
            className="bg-background flex max-w-[340px] min-w-0 flex-[1_1_260px] flex-col gap-[13px] rounded-[14px] border p-5 sm:mt-11"
            role="img"
            aria-label="Your last six months, from top 31% in June to top 20% in November."
          >
            <p className="m-0 text-[15px] font-semibold">
              Your last six months
            </p>
            {MONTHS.map(([month, top]) => (
              <div
                key={month}
                className="grid grid-cols-[64px_minmax(0,1fr)_64px] items-center gap-2.5"
              >
                <span className="ss-mono text-muted-foreground text-[11px]">
                  {month} 2026
                </span>
                <Bar width={`${100 - top}%`} className="h-2" />
                <span className="ss-num text-right text-sm">Top {top}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function SectionHead({
  label,
  title,
  aside,
}: {
  label: string;
  title: string;
  aside?: string;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
      <div className="flex max-w-[680px] flex-col gap-4">
        <p className="ss-label m-0">{label}</p>
        <h2 className="ss-title">{title}</h2>
      </div>
      {aside && <p className="ss-body m-0 max-w-[380px]">{aside}</p>}
    </div>
  );
}

function ThreeReads() {
  return (
    <section className="pb-28">
      <div className="ss-wrap flex flex-col gap-10">
        <SectionHead
          label="What a rank tells you"
          title="Three ways to read one number."
          aside="Your match rate is matches divided by right swipes. On its own it's hard to read. Next to everyone else's, it says something."
        />
        <div className="ss-cells grid-cols-[repeat(auto-fit,minmax(300px,1fr))]">
          <div className="flex flex-col gap-5 p-7">
            <div
              className="flex flex-col gap-2.5"
              role="img"
              aria-label="Demo field of 486 profiles, with your bar marked at 21.4%."
            >
              <FieldBars height={96} />
              <div className="ss-mono text-muted-foreground flex justify-between text-[11px]">
                <span>0%</span>
                <span className="text-primary">You · 21.4%</span>
                <span>64%</span>
              </div>
            </div>
            <ReadText
              num="#96"
              of="of 486"
              title="Your place in the field"
              body="Everyone who swiped enough that season, ranked by match rate. Yours is one row on that board."
            />
          </div>
          <div className="flex flex-col gap-5 p-7">
            <div
              className="flex h-[122px] flex-wrap content-end gap-1.5"
              role="img"
              aria-label="Your rank among 312 men into women: 58."
            >
              <span className="ss-mono rounded-full border px-[11px] py-[7px] text-xs">
                Men
              </span>
              <span className="ss-mono rounded-full border px-[11px] py-[7px] text-xs">
                into women
              </span>
              <span className="ss-mono bg-foreground text-background rounded-full border px-[11px] py-[7px] text-xs">
                312 profiles
              </span>
            </div>
            <ReadText
              num="#58"
              of="of 312"
              title="Your place among your peers"
              body="Ranked again against people of your gender who are into the same people as you."
            />
          </div>
          <div className="flex flex-col gap-5 p-7">
            <div
              className="flex h-[122px] items-end gap-2"
              role="img"
              aria-label="Top share by month, from 31% in June to 20% in November."
            >
              {MONTHS.map(([month, top], i) => (
                <div
                  key={month}
                  className="flex flex-1 flex-col items-center gap-1.5"
                >
                  <div
                    className={cn(
                      "w-full rounded-t",
                      i === MONTHS.length - 1 ? "bg-primary" : "bg-muted",
                    )}
                    style={{ height: Math.round((100 - top) * 1.1) }}
                  />
                  <span className="ss-mono text-muted-foreground text-[10px]">
                    {month}
                  </span>
                </div>
              ))}
            </div>
            <ReadText
              num="+8"
              of="places since October"
              title="How you moved"
              body="Every month, quarter and year closes with its own rank, so a new photo or a quieter month shows up as a move."
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function ReadText({
  num,
  of,
  title,
  body,
}: {
  num: string;
  of: string;
  title: string;
  body: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="ss-num m-0 text-4xl">
        {num} <span className="text-muted-foreground text-lg">{of}</span>
      </p>
      <h3 className="ss-heading m-0 text-xl leading-7">{title}</h3>
      <p className="ss-body m-0">{body}</p>
    </div>
  );
}

function HowItWorks() {
  return (
    <section id="how-it-works" className="ss-ink dark scroll-mt-20 py-28">
      <div className="ss-wrap flex flex-col gap-10">
        <div className="flex max-w-[720px] flex-col gap-4">
          <p className="ss-label m-0">How it works</p>
          <h2 className="ss-title">One file in, one rank per season out.</h2>
        </div>
        <div className="ss-cells grid-cols-[repeat(auto-fit,minmax(260px,1fr))]">
          {STEPS.map((step) => (
            <div key={step.title} className="flex flex-col gap-3 p-7">
              <p className="ss-num m-0 text-4xl">{step.n}</p>
              <p className="m-0 text-[17px] font-semibold">{step.title}</p>
              <p className="ss-body m-0">{step.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function TheBoard() {
  return (
    <section className="py-28">
      <div className="ss-wrap flex flex-wrap items-center gap-x-[72px] gap-y-12">
        <div className="flex max-w-[480px] flex-[1_1_380px] flex-col gap-5">
          <p className="ss-label m-0">The board</p>
          <h2 className="ss-title">Everyone who swiped, on one board.</h2>
          <p className="ss-body m-0">
            Each row is one person&apos;s match rate for the season, with their
            age, city and who they&apos;re into. Filter to men or women, or jump
            straight to the rows around yours.
          </p>
          <p className="ss-mono text-muted-foreground m-0 text-xs">
            Anonymous. Photos optional, faces blurred.
          </p>
        </div>
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-2.5">
          <div
            className="overflow-x-auto rounded-2xl border shadow-[0_1px_2px_oklch(0_0_0/.05),0_18px_48px_-18px_oklch(0_0_0/.18)]"
            role="img"
            aria-label="Six demo rows from the board: rank, a face-blurred photo or none, age, city, who they're into and match rate."
          >
            <div className="min-w-[520px]">
              <div
                className={cn(ROW, "ss-label min-h-11 border-t-0 text-[11px]")}
              >
                <span>Rank</span>
                <span>Dater</span>
                <span>Into</span>
                <span>Match rate</span>
              </div>
              {TOP.map((row, i) => (
                <BoardRow key={row.who + row.place} rank={i + 1} row={row} />
              ))}
            </div>
          </div>
          <p className="ss-mono text-muted-foreground m-0 text-xs">
            Demo rows.
          </p>
        </div>
      </div>
    </section>
  );
}

function WithProfileCompare() {
  const leads = [0, 1, 3].map((index) => ({
    row: TOP[index]!,
    rank: index + 1,
  }));
  return (
    <section className="pb-28">
      <div className="ss-wrap">
        <div className="flex flex-wrap items-center gap-x-14 gap-y-10 rounded-3xl border p-[clamp(32px,5vw,56px)]">
          <div className="flex max-w-[520px] flex-[1_1_360px] flex-col gap-[18px]">
            <p className="ss-label m-0">SwipeRank + Profile Compare</p>
            <h2 className="ss-title text-[clamp(30px,3vw,42px)]">
              See what the top of the board leads with.
            </h2>
            <p className="ss-body m-0">
              Top profiles that share photos show which one they open with and
              how many they use. Put your own photos side by side in Profile
              Compare and choose your order.
            </p>
            <div>
              <ButtonLink
                href={PROFILE_COMPARE_HREF}
                size="lg"
                variant="outline"
              >
                Open Profile Compare
              </ButtonLink>
            </div>
          </div>
          <div
            className="grid min-w-0 flex-[1_1_380px] grid-cols-3 gap-3"
            role="img"
            aria-label="Lead photos of three demo top profiles, faces blurred."
          >
            {leads.map(({ row, rank }) => (
              <div key={rank} className="flex flex-col gap-2">
                <div className="bg-muted relative aspect-[4/5] overflow-hidden rounded-xl">
                  <Image
                    src={row.photo!}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 200px, 30vw"
                    className="object-cover object-[50%_30%]"
                  />
                  <span className="ss-mono bg-background text-foreground absolute top-2 left-2 rounded-full px-2 py-[5px] text-[11px] leading-none">
                    #{rank}
                  </span>
                </div>
                <span className="ss-mono text-muted-foreground text-[11px]">
                  {row.who} · {pct(rateOf(row))}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className="pb-24">
      <div className="ss-wrap flex flex-wrap gap-x-[72px] gap-y-8">
        <div className="max-w-[400px] flex-[1_1_320px]">
          <p className="ss-label m-0 mb-4">Questions · {FAQ.length}</p>
          <h2 className="ss-title text-[clamp(32px,3.2vw,44px)]">
            What goes into a rank.
          </h2>
        </div>
        <div className="min-w-0 flex-[999_1_560px] border-b">
          {FAQ.map((item, index) => (
            <details
              key={item.q}
              open={index === 0}
              className="group border-t py-[22px]"
            >
              <summary className="flex cursor-pointer list-none justify-between gap-4 text-[17px] font-semibold [&::-webkit-details-marker]:hidden">
                {item.q}
                <Plus
                  className="size-5 flex-none transition-transform group-open:rotate-45 motion-reduce:transition-none"
                  aria-hidden
                />
              </summary>
              <p className="ss-body m-0 mt-3 max-w-[680px]">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <CtaSplit
      label="SwipeRank"
      title="Where do you land this month?"
      lead="One Tinder export gives you a rank for every month, quarter and year you swiped, and a card to keep."
      actions={
        <ButtonLink href={UPLOAD_HREF} size="lg">
          Find my SwipeRank
        </ButtonLink>
      }
      visual={<RankCard />}
    />
  );
}

function RankCard() {
  return (
    <div
      className="w-full max-w-[460px]"
      role="img"
      aria-label="Demo SwipeRank card: top 20%, rank 96 of 486 in November 2026, match rate 21.4%."
    >
      <div className="ss-ink dark border-ink-border flex flex-col gap-[22px] rounded-[20px] border bg-[color-mix(in_oklch,var(--ink-foreground)_5%,var(--ink))] p-5 shadow-[0_24px_64px_-20px_oklch(0_0_0/.5)] sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Avatar photo={YOU.photo} size={42} />
            <div>
              <p className="m-0 font-semibold">Your SwipeRank</p>
              <p className="ss-mono text-ink-muted-foreground m-0 mt-0.5 text-xs">
                {YOU.who} · {YOU.place}
              </p>
            </div>
          </div>
          <span className="ss-label m-0">Nov 2026</span>
        </div>
        <div>
          <p className="m-0 text-[clamp(52px,7vw,84px)] leading-[.92] font-extrabold tracking-[-0.05em]">
            Top 20%
          </p>
          <p className="ss-mono text-ink-muted-foreground m-0 mt-3 text-[13px]">
            #96 of 486 eligible profiles
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <FieldBars ink height={64} />
          <div className="ss-mono text-ink-muted-foreground flex justify-between text-[11px]">
            <span>0%</span>
            <span>You · 21.4%</span>
            <span>64%</span>
          </div>
        </div>
        <div className="ss-cells grid-cols-3">
          {[
            { k: "Match rate", v: "21.4%", rose: true },
            { k: "Peers", v: "#58" },
            { k: "October", v: "Top 22%" },
          ].map((cell) => (
            <div
              key={cell.k}
              className="flex min-w-0 flex-col gap-1.5 px-3 py-[13px] sm:px-[15px]"
            >
              <p className="ss-label m-0 text-[11px]">{cell.k}</p>
              <p
                className={cn(
                  "ss-num m-0 text-lg sm:text-[22px]",
                  cell.rose && "text-primary",
                )}
              >
                {cell.v}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ page */

export function SwipeRankLanding() {
  return (
    <main className="bg-background text-foreground">
      <Hero />
      <ThreeReads />
      <HowItWorks />
      <TheBoard />
      <WithProfileCompare />
      <Faq />
      <FinalCta />
    </main>
  );
}
