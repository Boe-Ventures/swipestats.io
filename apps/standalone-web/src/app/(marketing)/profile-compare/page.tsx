import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";

import { cn } from "@/components/ui/lib/utils";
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
    a: "You can start a comparison and arrange profile variants for free. AI profile roasts and feedback require SwipeStats Plus or Elite; the editor shows the upgrade options before you generate them.",
  },
  {
    q: "Will my profile be public?",
    a: "Your comparison starts private. Publishing a comparison or sharing an AI roast is a separate choice. Review what you are sharing before you publish a link.",
  },
  {
    q: "Does this update my dating apps?",
    a: "No. This is a workspace for planning and reviewing your profile. You decide which changes to make, then apply them in the dating app yourself.",
  },
  {
    q: "Does this tell me which version will get more matches?",
    a: "No. Comparing layouts and getting AI feedback can help you make a more informed choice, but neither measures how people will respond. There is no guaranteed match increase or live A/B test on your dating apps.",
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
    body: "Compare the versions, get an optional AI second opinion, then update your dating app when you are ready.",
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
            See your profile before someone else does.
          </h1>
          <p className="ss-lede">
            The right photos. A bio that sounds like you. A better opening line.
            Put your dating profiles side by side and decide what feels right.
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

function AiFeedback() {
  return (
    <section className="ss-ink dark py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-wrap gap-x-24 gap-y-14">
        <div className="flex max-w-[520px] min-w-0 flex-[1_1_380px] flex-col gap-6">
          <p className="ss-label text-primary!">
            Optional AI feedback · Plus &amp; Elite
          </p>
          <h2 className="ss-title">A second opinion with something to say.</h2>
          <p className="ss-body">
            Get an AI profile roast that looks at your photos, prompts, and bio
            together. Use the suggestions that sound like you. Leave the rest.
          </p>
          <div>
            <StartLink placement="ai">Start with my profile</StartLink>
          </div>
          <p className="ss-mono m-0 text-xs text-(--ink-muted-foreground)">
            Comparison is free to start. AI feedback is a paid feature.
          </p>
        </div>
        <div className="ss-cells min-w-0 flex-[1_1_420px] grid-cols-1">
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
            comparison or share a roast. Nothing changes on Tinder or Hinge
            until you make the change there yourself.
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

function FinalCta() {
  return (
    <section className="pb-28 max-[720px]:pb-16">
      <div className="ss-wrap">
        <div className="bg-primary text-primary-foreground flex flex-wrap items-end justify-between gap-8 rounded-[28px] p-[clamp(32px,6vw,88px)]">
          <div className="flex max-w-[680px] min-w-0 flex-col gap-4">
            <p className="ss-label text-inherit opacity-80">
              Your next first impression
            </p>
            <h2 className="ss-display text-[clamp(40px,5vw,72px)]">
              Make a profile that feels like you.
            </h2>
          </div>
          <Link
            href={`${START_HREF}&placement=footer`}
            prefetch={false}
            className={cn(
              marketingButton({ size: "lg" }),
              "h-[52px] bg-white text-gray-950 shadow-none hover:bg-gray-100 max-[480px]:w-full",
            )}
          >
            Build my profile for free
            <ArrowRight className="size-4" aria-hidden />
          </Link>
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
