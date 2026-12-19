import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";

import { cn } from "@/components/ui/lib/utils";
import { SwipeStatsMark } from "@/components/ui/SwipeStatsMark";
import {
  PROFILE_ROAST_LENS_KEYS,
  PROFILE_ROAST_LENSES,
  type ProfileRoastLensKey,
} from "@/lib/ai/profile-roast-lenses";
import { marketingOgImage } from "@/lib/og-images";
import { FaqList } from "../_components/FaqList";
import { marketingButton } from "../_components/marketing-ui";
import { ProfileCompareIllustration } from "./ProfileCompareIllustration";

const START_HREF = "/try?source=profile_compare_landing";
const description =
  "Compare dating profile photos, prompts, and bios side by side. Build Tinder and Hinge profile variants, explore AI feedback, and start free with SwipeStats.";
const ogImage = marketingOgImage({
  title: "See your profile before someone else does.",
  path: "/profile-compare",
  variant: "centered",
});

export const metadata: Metadata = {
  title: "Dating Profile Compare: Photos, Prompts & Bios",
  description,
  alternates: { canonical: "/profile-compare" },
  openGraph: {
    title: "Your next first impression | SwipeStats",
    description,
    url: "/profile-compare",
    images: [
      {
        url: ogImage,
        width: 1200,
        height: 630,
        alt: "SwipeStats Profile Compare",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Your next first impression | SwipeStats",
    description,
    images: [ogImage],
  },
};

const features = [
  {
    label: "Photos",
    title: "Find your opening photo",
    body: "Put your photos in a different order and see how the whole profile reads. Keep the adventure shot, try a clearer portrait first.",
  },
  {
    label: "Words",
    title: "Give your words a second draft",
    body: "Compare a new bio or prompt answer with your original. See which version gives someone a better place to start a conversation.",
  },
  {
    label: "Versions",
    title: "Keep your options side by side",
    body: "Build variants for Tinder and Hinge, or try different versions for the same app. Your photos stay together in one library.",
  },
];

const faqs = [
  {
    q: "Do I need my Tinder or Hinge data export?",
    a: "No. You can start with your photos and add prompts and a bio yourself. Importing your dating data is optional and can bring existing content into SwipeStats.",
  },
  {
    q: "Can I try it without signing up?",
    a: "Yes. The start button opens a guest workspace. Create an account when you want to keep access across browsers and devices.",
  },
  {
    q: "What is free, and what is paid?",
    a: "You can start a comparison and arrange profile variants for free. AI profile roasts and feedback require SwipeStats Plus or Elite.",
  },
  {
    q: "Will my profile be public?",
    a: "Your comparison starts private. Publishing a comparison or sharing an AI roast is a separate choice.",
  },
];

const steps = [
  {
    title: "Bring your photos",
    body: "Open a guest workspace and add photos to your library. No waiting for a dating-app export.",
  },
  {
    title: "Build a few versions",
    body: "Choose an app, arrange your photos, and add your prompts and bio. Try another order or another angle.",
  },
  {
    title: "Choose what to change",
    body: "Compare the versions, get roasted if you dare, and keep the one that feels like you.",
  },
];

const roastPoints = [
  {
    title: "A role for every photo",
    body: "Keep, maybe, or cut suggestions, with an explanation of what each photo adds.",
  },
  {
    title: "Words you can work with",
    body: "Alternative prompt answers and bio rewrites to help you get past the blank page.",
  },
  {
    title: "A place to start",
    body: "Prioritized changes to consider, rather than a pile of disconnected opinions.",
  },
];

function StartLink({
  children = "Build my profile",
  placement,
  className,
}: {
  children?: React.ReactNode;
  placement: string;
  className?: string;
}) {
  return (
    <Link
      href={`${START_HREF}&placement=${placement}`}
      prefetch={false}
      className={cn(marketingButton({ size: "lg" }), className)}
    >
      {children}
      <ArrowRight className="size-4" aria-hidden />
    </Link>
  );
}

function Hero() {
  return (
    <section className="pt-[72px] pb-24 max-[720px]:pt-12 max-[720px]:pb-16">
      <div className="ss-wrap flex flex-wrap items-center gap-14">
        <div className="flex max-w-[560px] min-w-0 flex-[1_1_420px] flex-col gap-7">
          <p className="ss-label ss-label-rose">Profile Compare</p>
          <h1 className="ss-display text-[clamp(48px,5.8vw,84px)]">
            Which version of you should they see?
          </h1>
          <p className="ss-lede">
            Reorder your photos, rewrite a prompt, try a new bio. See each
            version the way a match would, side by side, and keep the one that
            feels like you.
          </p>
          <div className="flex flex-wrap gap-3">
            <StartLink placement="hero" />
            <a
              href="#how-it-works"
              className={marketingButton({ variant: "ghost", size: "lg" })}
            >
              See how it works
            </a>
          </div>
          <ul className="ss-mono text-muted-foreground m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0 text-[13px]">
            {[
              "Start free",
              "No data export needed",
              "Private until you publish",
            ].map((item) => (
              <li key={item} className="flex items-center gap-1.5">
                <Check className="size-3.5" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="min-w-0 flex-[1_1_520px]">
          <ProfileCompareIllustration />
        </div>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section className="border-border border-t py-24 max-[720px]:py-16">
      <div className="ss-wrap flex flex-col gap-12">
        <div className="flex flex-wrap items-end justify-between gap-x-16 gap-y-6">
          <div className="flex max-w-[720px] flex-col gap-5">
            <p className="ss-label ss-label-rose">
              Small changes. A different impression.
            </p>
            <h2 className="ss-title">Make the whole profile work together.</h2>
          </div>
          <p className="ss-body max-w-[400px]">
            An excellent photo can still be the wrong opener. A good prompt can
            get lost in the mix. See the full story before you change it.
          </p>
        </div>
        <div className="ss-cells grid-cols-1 md:grid-cols-3">
          {features.map((feature) => (
            <div
              key={feature.title}
              className="flex flex-col gap-3.5 p-9 max-[720px]:p-7"
            >
              <p className="ss-mono text-primary m-0 text-[13px]">
                {feature.label}
              </p>
              <h3 className="ss-heading">{feature.title}</h3>
              <p className="ss-body">{feature.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-24 pb-28 max-[720px]:pb-16">
      <div className="ss-wrap flex flex-wrap gap-x-24 gap-y-12">
        <div className="flex max-w-[400px] flex-[1_1_300px] flex-col gap-5">
          <p className="ss-label ss-label-rose">How it works</p>
          <h2 className="ss-title">Start with the photos you already have.</h2>
        </div>
        <ol className="m-0 flex min-w-0 flex-[2_1_520px] list-none flex-col p-0">
          {steps.map((step, i) => (
            <li
              key={step.title}
              className="border-border flex gap-8 border-t py-7 last:border-b max-[720px]:gap-5"
            >
              <span className="ss-mono text-primary w-14 shrink-0 text-[32px] leading-none max-[720px]:w-10 max-[720px]:text-[24px]">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div className="flex flex-col gap-2">
                <h3 className="ss-heading">{step.title}</h3>
                <p className="ss-body">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// The verdict line each lens opens with, in the format its rubric asks for.
const LENS_VERDICTS: Partial<Record<ProfileRoastLensKey, string>> = {
  buildwithareum: "Areum Checklist: 6/10",
  datingbyblaine: "Blaine Lens: dateable but vague",
  kelseywonderlin: "Kelsey Lens: secure but vague",
  davidmeessen: "David Lens: polished but cold",
  jamiedate: "Jamie Lens: car selfie tax",
};

const creatorLenses = PROFILE_ROAST_LENS_KEYS.flatMap((key) => {
  const lens = PROFILE_ROAST_LENSES[key];
  const verdict = LENS_VERDICTS[key];
  return lens.imageSrc && verdict ? [{ key, lens, verdict }] : [];
});

const lensCard =
  "flex min-w-0 flex-col gap-4 rounded-[18px] border border-white/10 bg-white/[0.04] p-6";

function AiFeedback() {
  return (
    <section className="ss-ink dark py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-col gap-14">
        <div className="flex max-w-[640px] flex-col gap-6">
          <p className="ss-label text-primary!">AI roasts · Plus &amp; Elite</p>
          <h2 className="ss-title">Pick who roasts your profile.</h2>
          <p className="ss-body">
            Run your photos, prompts and bio through a dating creator&apos;s own
            rubric, or let the SwipeStats roast choose the heat. Keep what
            sounds like you.
          </p>
          <div>
            <StartLink placement="ai">Roast my profile</StartLink>
          </div>
        </div>

        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
          <li className={lensCard}>
            <div className="flex items-center gap-3">
              <SwipeStatsMark tile className="size-12 shrink-0" />
              <div className="min-w-0">
                <p className="m-0 font-semibold">SwipeStats Roast</p>
                <p className="ss-mono m-0 text-xs text-(--ink-muted-foreground)">
                  Pick your heat
                </p>
              </div>
            </div>
            <p className="ss-body m-0">
              A read across your photos, prompts and bio, as kind or as brutal
              as you ask for.
            </p>
            <div className="mt-auto flex flex-wrap gap-2">
              {["Helpful", "Mild", "Spicy"].map((heat) => (
                <span
                  key={heat}
                  className={cn(
                    "ss-mono rounded-full border px-2.5 py-1 text-[11px] uppercase",
                    heat === "Spicy"
                      ? "border-primary/40 bg-primary/15 text-primary"
                      : "border-white/15 text-(--ink-muted-foreground)",
                  )}
                >
                  {heat}
                </span>
              ))}
            </div>
          </li>
          {creatorLenses.map(({ key, lens, verdict }) => (
            <li key={key} className={lensCard}>
              <div className="flex items-center gap-3">
                <Image
                  src={lens.imageSrc!}
                  alt={lens.creatorName}
                  width={48}
                  height={48}
                  className="size-12 shrink-0 rounded-full object-cover ring-1 ring-white/15"
                />
                <div className="min-w-0">
                  <p className="m-0 truncate font-semibold">
                    {lens.creatorName}
                  </p>
                  <p className="ss-mono m-0 truncate text-xs text-(--ink-muted-foreground)">
                    {lens.handle}
                  </p>
                </div>
              </div>
              <p className="ss-body m-0">{lens.blurb}</p>
              <p className="ss-mono mt-auto self-start rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 text-[12px] text-white">
                {verdict}
              </p>
            </li>
          ))}
        </ul>

        <div className="ss-cells min-w-0 grid-cols-1 md:grid-cols-3">
          {roastPoints.map((point) => (
            <div key={point.title} className="flex flex-col gap-2 px-8 py-7">
              <h3 className="ss-heading text-[19px]">{point.title}</h3>
              <p className="ss-body">{point.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Privacy() {
  return (
    <section className="py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-wrap items-baseline gap-x-24 gap-y-8">
        <h2 className="ss-title max-w-[520px] flex-[1_1_380px]">
          Your work in progress stays yours.
        </h2>
        <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-4">
          <p className="ss-lede">
            Comparisons start private. You choose whether to publish a
            comparison or share a roast.
          </p>
          <Link href="/privacy" className="ss-link">
            How SwipeStats handles your data →
          </Link>
        </div>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section
      id="faq"
      className="border-border border-t py-24 max-[720px]:py-16"
    >
      <div className="ss-wrap flex flex-wrap gap-x-24 gap-y-12">
        <div className="flex max-w-[380px] flex-[1_1_300px] flex-col gap-5">
          <p className="ss-label ss-label-rose">FAQ</p>
          <h2 className="ss-title">Before you start.</h2>
        </div>
        <div className="min-w-0 flex-[2_1_520px]">
          <FaqList items={faqs} />
        </div>
      </div>
    </section>
  );
}

type RollCard =
  | { kind: "photo"; src: string; alt: string }
  | { kind: "prompt"; prompt: string; answer: string };

/** Demo photos have faces blurred in the files themselves. */
const cameraRoll: RollCard[] = [
  {
    kind: "photo",
    src: "/demo/profile-photo-3.jpg",
    alt: "Portrait in New York, face blurred",
  },
  {
    kind: "prompt",
    prompt: "Together we could",
    answer: "Find the best cinnamon bun in Oslo.",
  },
  {
    kind: "photo",
    src: "/demo/profile-photo-1.jpg",
    alt: "At sunset by the water, face blurred",
  },
  {
    kind: "photo",
    src: "/demo/profile-photo-4.jpg",
    alt: "With a dog, face blurred",
  },
  {
    kind: "prompt",
    prompt: "A shower thought I recently had",
    answer: "Fourteen tries is a reasonable number of cinnamon buns.",
  },
  {
    kind: "photo",
    src: "/demo/profile-photo-2.jpg",
    alt: "At a marina, face blurred",
  },
  {
    kind: "prompt",
    prompt: "I'm looking for",
    answer: "Someone who is up for anything.",
  },
  {
    kind: "photo",
    src: "/demo/profile-photo-5.jpg",
    alt: "A group of friends on a beach, faces blurred",
  },
];

function RollItem({ card, offset }: { card: RollCard; offset: boolean }) {
  return (
    <div
      className={cn(
        "border-border bg-background h-[220px] w-[168px] flex-none overflow-hidden rounded-2xl border shadow-sm max-sm:h-[180px] max-sm:w-[136px]",
        offset && "translate-y-8",
      )}
    >
      {card.kind === "photo" ? (
        <Image
          src={card.src}
          alt={card.alt}
          width={336}
          height={440}
          loading="eager"
          className="size-full object-cover"
        />
      ) : (
        <div className="flex size-full flex-col justify-end gap-2 p-4">
          <p className="ss-label m-0 text-[10.5px]">{card.prompt}</p>
          <p className="ss-heading m-0 text-[16px] leading-[22px]">
            {card.answer}
          </p>
        </div>
      )}
    </div>
  );
}

function FinalCta() {
  return (
    <section className="pb-28 max-[720px]:pb-16">
      <div className="ss-wrap">
        <div className="bg-primary/[0.06] border-primary/15 overflow-hidden rounded-[28px] border">
          <div className="mx-auto flex max-w-[720px] flex-col items-center gap-6 px-6 pt-[clamp(48px,7vw,96px)] text-center">
            <p className="ss-label ss-label-rose">Your next first impression</p>
            <h2 className="ss-display text-[clamp(40px,5vw,72px)]">
              Make a profile that feels like you.
            </h2>
            <p className="ss-lede max-w-[520px]">
              Start with the photos you already have. Try another order, rewrite
              a prompt, and keep the version you like.
            </p>
            <Link
              href={`${START_HREF}&placement=footer`}
              prefetch={false}
              className={cn(
                marketingButton({ variant: "primary", size: "lg" }),
                "h-[52px] max-[480px]:w-full",
              )}
            >
              Build my profile for free
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>

          <div className="relative mt-14 overflow-hidden pb-16" aria-hidden>
            <div className="animate-marquee flex w-max gap-4 [animation-duration:60s] motion-reduce:animate-none">
              {[...cameraRoll, ...cameraRoll].map((card, i) => (
                <RollItem key={i} card={card} offset={i % 2 === 1} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function ProfileComparePage() {
  return (
    <>
      <Hero />
      <Features />
      <HowItWorks />
      <AiFeedback />
      <Privacy />
      <Faq />
      <FinalCta />
    </>
  );
}
