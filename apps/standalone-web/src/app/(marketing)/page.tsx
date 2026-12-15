import type { Metadata } from "next";
import Link from "next/link";
import { withInternalUtm } from "@/lib/cta-links";
import { Check, Upload } from "lucide-react";
import { cn } from "@/components/ui/lib/utils";
import { GridBg, marketingButton } from "./_components/marketing-ui";
import { FaqList } from "./_components/FaqList";
import { HeroDashboard } from "./_components/HeroDashboard";
import { HomeFunnel } from "./_components/HomeFunnel";
import { NewsletterSignup } from "./_components/NewsletterSignup";
import { ProfileComparePreview } from "./profile-compare/ProfileComparePreview";
import { ResearchBanner } from "./ResearchBanner";
import homepageOg from "@/lib/generated/homepage-og.png";
import { SWIPESTATS_ORGANIZATION_JSON_LD } from "@/lib/agent-metadata";

const homeOgImage = homepageOg.src;

export const metadata: Metadata = {
  title: "Analyze Your Dating App Data",
  description:
    "Upload your Tinder or Hinge data anonymously and get insights into your dating patterns. Compare your swipes, matches, and messages with others worldwide.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    title: "SwipeStats - Analyze Your Dating App Data",
    description:
      "Upload your Tinder or Hinge data anonymously and get insights into your dating patterns. Compare your swipes, matches, and messages with others worldwide.",
    url: "/",
    images: [
      {
        url: homeOgImage,
        width: 1200,
        height: 630,
        alt: "SwipeStats dating analytics dashboard",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Your dating data, finally visualized",
    description:
      "Every swipe, match, and message, turned into charts and ranked against 12,000+ profiles.",
    images: [homeOgImage],
  },
};

const HOW_TO = "/how-to-request-your-data";
const UPLOAD = "/upload?provider=tinder";
/** Soft rose radial glow. The warm accent from the original home, dialed down. */
function RoseGlow({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute -z-10 rounded-full blur-3xl [background:radial-gradient(circle,oklch(0.72_0.17_15/0.16),transparent_70%)]",
        className,
      )}
    />
  );
}

/* ----------------------------------------------------------------- hero */

function Hero() {
  return (
    <section className="relative overflow-x-clip pt-16 pb-12 sm:pt-[88px]">
      <GridBg />
      <RoseGlow className="top-[-160px] left-1/2 h-[560px] w-[680px] -translate-x-1/2" />
      <div className="mx-auto max-w-[1280px] px-5 md:px-8">
        <div className="mx-auto flex max-w-[980px] flex-col items-center gap-7 text-center">
          <Link
            href="/leaderboard"
            className="ss-chip ss-mono text-muted-foreground hover:text-foreground text-xs"
          >
            <i className="bg-primary size-1.5 rounded-full" aria-hidden />
            12,000+ anonymous profiles to compare against
          </Link>
          {/* Backup: render <HeroHeadlineRotating /> here for the rotating
              Tinder/Hinge/Bumble typewriter variant (_components/HeroHeadlineRotating). */}
          <h1 className="ss-display">Is it you, or is it the app?</h1>
          <p className="ss-lede max-w-[600px]">
            Upload your Tinder, Hinge or Raya export. See every swipe, match and
            message as charts, and where you rank among people like you.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href={withInternalUtm(UPLOAD, {
                medium: "homepage_hero",
                campaign: "upload_data",
                content: "upload",
              })}
              className={marketingButton({ variant: "primary", size: "lg" })}
            >
              <Upload className="h-4 w-4" aria-hidden />
              Upload your data
            </Link>
            <Link
              href={withInternalUtm(HOW_TO, {
                medium: "homepage_hero",
                campaign: "upload_data",
                content: "request_instructions",
              })}
              className={marketingButton({ variant: "ghost", size: "lg" })}
            >
              How to request it
            </Link>
          </div>
          <ul className="ss-mono text-muted-foreground flex flex-wrap justify-center gap-x-5 gap-y-2 text-[13px]">
            {[
              "Free to upload",
              "100% anonymous",
              "No account required",
              "Open source",
            ].map((item) => (
              <li key={item} className="flex items-center gap-1.5">
                <Check className="size-3.5" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-14">
          <HeroDashboard />
        </div>

        <div className="mt-8 text-center">
          <Link
            href={withInternalUtm(UPLOAD, {
              medium: "homepage_demo",
              campaign: "upload_data",
              content: "upload",
            })}
            className="ss-link inline-flex items-center gap-1.5 text-[15px]"
          >
            Get your own SwipeStats →
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- cited */

const cited = [
  { label: "University of Chicago", href: "/research" },
  {
    label: "APA · peer-reviewed",
    href: "https://psycnet.apa.org/record/2025-41529-001",
  },
  {
    label: "1.2M+ YouTube views",
    href: "https://www.youtube.com/watch?v=02Ss76rFInw",
  },
  {
    label: "Open source on GitHub",
    href: "https://github.com/Boe-Ventures/swipestats.io",
  },
];

function Cited() {
  return (
    <section className="border-border border-y">
      <div className="ss-wrap flex flex-wrap items-center gap-x-12 gap-y-4 py-7">
        <p className="ss-label">Cited and covered</p>
        {cited.map(({ label, href }) => {
          const external = href.startsWith("http");
          return (
            <a
              key={label}
              href={href}
              {...(external
                ? { target: "_blank", rel: "noopener noreferrer" }
                : {})}
              className="hover:text-primary text-[17px] font-bold tracking-[-0.02em] underline-offset-4 transition-colors hover:underline"
            >
              {label}
              {external && (
                <span
                  aria-hidden
                  className="text-muted-foreground ml-1 text-[13px]"
                >
                  ↗
                </span>
              )}
            </a>
          );
        })}
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- how it works */

const steps = [
  {
    title: "Request your data",
    body: "Ask Tinder or Hinge for your export. It arrives by email in a day or two.",
  },
  {
    title: "Upload anonymously",
    body: "Name, email and phone are removed in your browser. We only ever see a hashed ID.",
  },
  {
    title: "See your insights",
    body: "Match rate, response times, ghosting and where you stand in your cohort.",
  },
  {
    title: "Compare and share",
    body: "Stack up against people like you worldwide, or share a profile with friends.",
  },
];

function HowItWorks() {
  return (
    <section id="how-it-works" className="py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-col gap-14">
        <div className="flex flex-wrap items-end justify-between gap-x-16 gap-y-6">
          <div className="flex max-w-[720px] flex-col gap-5">
            <p className="ss-label ss-label-rose">How it works</p>
            <h2 className="ss-title">Four steps. Your name stays out of it.</h2>
          </div>
          <p className="ss-body max-w-[400px]">
            Your file never reaches a server with your name on it. Identifiers
            are stripped in your browser before anything is uploaded.
          </p>
        </div>
        <div className="ss-cells grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, i) => (
            <div key={step.title} className="flex min-h-60 flex-col gap-4 p-8">
              <p className="ss-mono text-primary m-0 text-[44px] font-medium">
                {String(i + 1).padStart(2, "0")}
              </p>
              <h3 className="ss-heading">{step.title}</h3>
              <p className="ss-body">{step.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- funnel */

function Funnel() {
  return (
    <section className="pb-28 max-[720px]:pb-16">
      <div className="ss-wrap flex flex-wrap items-start gap-14">
        <div className="flex max-w-[440px] flex-[1_1_340px] flex-col gap-6 pt-12 max-[720px]:pt-0">
          <p className="ss-label ss-label-rose">The funnel</p>
          <h2 className="ss-title">Find where your matches stall.</h2>
          <p className="ss-body">
            Follow every right swipe through to the conversations that actually
            happened. A weak first step points at your photos; a weak last step
            points at your openers.
          </p>
          <Link
            href={withInternalUtm(UPLOAD, {
              medium: "homepage_funnel",
              campaign: "upload_data",
              content: "upload",
            })}
            className="ss-link"
          >
            Build your own funnel →
          </Link>
        </div>
        <div className="min-w-0 flex-[2_1_560px]">
          <HomeFunnel />
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- profile compare */

function ProfileCompareBand() {
  return (
    <section className="ss-ink py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-wrap items-center gap-14">
        <div className="flex max-w-[460px] flex-[1_1_340px] flex-col gap-6">
          <p className="ss-label text-primary!">Profile Compare</p>
          <h2 className="ss-title">
            See your profile before someone else does.
          </h2>
          <p className="ss-body">
            Put two versions of your profile side by side: the opening photo,
            the bio, the prompts. Decide what feels like you before you swipe
            again.
          </p>
          <div>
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
        </div>
        <div className="text-foreground min-w-0 flex-[2_1_560px]">
          <ProfileComparePreview />
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- testimonials */

const quotes = [
  {
    body: "The detailed activity charts show exactly when I get the most matches. I adjusted my active hours based on the data and saw immediate improvement.",
    who: "Male, 26 · Sydney",
  },
  {
    body: "The profile comparison tool is brilliant. I can see my Tinder and Hinge profiles side by side and track which one performs better.",
    who: "Male, 29 · London",
  },
  {
    body: "Comparing my stats to the benchmarks helped me set realistic goals. Now I can see where I stand and what to improve.",
    who: "Male, 31 · Tirana",
  },
  {
    body: "Love the profile comparison feature. I tested different photo orders across apps and could see which setup got more matches.",
    who: "Female, 25 · Cape Town",
  },
];

function Testimonials() {
  return (
    <section className="py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-col gap-12">
        <div className="flex max-w-[720px] flex-col gap-5">
          <p className="ss-label ss-label-rose">From people who uploaded</p>
          <h2 className="ss-title">
            What people changed after seeing the numbers.
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          {quotes.map((q) => (
            <figure
              key={q.who}
              className="border-foreground m-0 flex flex-col gap-5 border-t-2 pt-6"
            >
              <blockquote className="m-0 text-[20px] leading-[1.45] font-medium tracking-[-0.01em] lg:text-[18px]">
                &ldquo;{q.body}&rdquo;
              </blockquote>
              <figcaption className="ss-mono text-muted-foreground text-[13px]">
                {q.who}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- research */

const tiers = [
  {
    label: "Starter",
    price: "$15",
    body: "10 profiles to test the data model.",
  },
  {
    label: "Standard · best value",
    price: "$50",
    body: "1,000 profiles with commercial and publication rights.",
  },
  {
    label: "Academic",
    price: "$1,500",
    body: "5,000+ profiles, scoped to your study.",
  },
];

function Research() {
  return (
    <section className="pb-28 max-[720px]:pb-16">
      <div className="ss-wrap">
        <div className="ss-cells flex flex-wrap rounded-3xl">
          <div className="flex flex-[2_1_440px] flex-col gap-6 p-12 max-[720px]:p-8">
            <p className="ss-label ss-label-rose">
              For researchers and creators
            </p>
            <h2 className="ss-title text-[clamp(32px,3.4vw,44px)]">
              12,000+ anonymized profiles, ready to analyze.
            </h2>
            <p className="ss-body">
              Observed behavior, not survey answers. Swipes, matches and message
              statistics in JSONL, ready for pandas or R.
            </p>
            <Link
              href={withInternalUtm("/research", {
                medium: "homepage_research",
                campaign: "research_datasets",
                content: "explore",
              })}
              className="ss-link"
            >
              Explore research data →
            </Link>
          </div>
          {tiers.map((tier) => (
            <Link
              key={tier.label}
              href={withInternalUtm("/research#pricing", {
                medium: "homepage_research",
                campaign: "research_datasets",
                content: "pricing",
              })}
              className="hover:bg-muted flex flex-[1_1_220px] flex-col justify-between gap-3 p-10 transition-colors max-[720px]:p-8"
            >
              <p className="ss-label">{tier.label}</p>
              <p className="ss-num m-0 text-[64px]">{tier.price}</p>
              <p className="ss-body">{tier.body}</p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- faq */

const faqs = [
  {
    q: "Is my data actually anonymous?",
    a: "Yes. Your name, email, phone and username are stripped in your browser before anything is uploaded. Your profile is linked to a hashed anonymous ID, never your real identity. We're open source, so you can check for yourself.",
  },
  {
    q: "What kind of insights can I gain?",
    a: "Your swipe patterns, match rates, response times, ghosting, and how you compare to thousands of others across your whole dating history. Real behavior, not self-reported guesses.",
  },
  {
    q: "How do I get my data from Tinder, Hinge or Raya?",
    a: "Request a copy of your data from the app. Tinder and Hinge usually email it within 24–48 hours. Raya is handled manually by their support team and can take days or weeks. Our guide walks through each app.",
  },
  {
    q: "How much of my history can I see?",
    a: "Your entire active history, even if you started back in 2012 when Tinder first launched.",
  },
  {
    q: "Does it work with Bumble?",
    a: "Not yet. Tinder, Hinge and Raya are supported today. Join the Bumble waitlist and we'll tell you the moment it's ready.",
  },
  {
    q: "Can I upload new data later?",
    a: "Anytime. Each upload can be compared with your previous one, so you can watch your dating life change over time.",
  },
  {
    q: "Does it cost anything?",
    a: "Uploading your data and seeing your insights is free. SwipeStats+ unlocks deeper percentile rankings and comparisons.",
  },
];

function Faq() {
  return (
    <section
      id="faq"
      className="border-border border-t py-28 max-[720px]:py-16"
    >
      <div className="ss-wrap flex flex-wrap gap-x-24 gap-y-12">
        <div className="flex max-w-[380px] flex-[1_1_300px] flex-col gap-5">
          <p className="ss-label ss-label-rose">FAQ</p>
          <h2 className="ss-title">The honest answers.</h2>
          <p className="ss-body">
            Still unsure?{" "}
            <Link href="/contact" className="ss-link">
              Talk to us
            </Link>
            .
          </p>
        </div>
        <div className="min-w-0 flex-[2_1_520px]">
          <FaqList items={faqs} />
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- final cta */

function FinalCta() {
  return (
    <section className="pb-28 max-[720px]:pb-16">
      <div className="ss-wrap">
        <div className="ss-ink dark flex flex-wrap items-end justify-between gap-12 rounded-[28px] p-[clamp(40px,6vw,88px)]">
          <div className="flex max-w-[560px] min-w-0 flex-[1_1_480px] flex-col gap-5">
            <p className="ss-label">Start today</p>
            <h2 className="ss-display text-[clamp(44px,5.6vw,80px)]">
              Your export is one email away.
            </h2>
            <p className="ss-lede">
              Request it from the app now and upload when it lands. Free,
              anonymous and open source.
            </p>
          </div>
          <div className="flex min-w-0 flex-[0_1_360px] flex-col gap-4">
            <Link
              href={withInternalUtm(UPLOAD, {
                medium: "homepage_final",
                campaign: "upload_data",
                content: "upload",
              })}
              className={cn(
                marketingButton({ variant: "primary", size: "lg" }),
                "h-[52px] w-full",
              )}
            >
              <Upload className="h-4 w-4" aria-hidden />
              Upload your data
            </Link>
            <NewsletterSignup
              topic="newsletter-general"
              source="data_request_reminder"
              autoFetch={false}
              buttonLabel="Remind me"
              placeholder="you@example.com"
              groupClassName="flex gap-2"
              inputClassName="h-11 min-w-0 flex-1 rounded-[10px] border border-white/20 bg-white/[0.07] px-4 text-[14.5px] text-white placeholder:text-white/40 focus:border-rose-500 focus:outline-none"
              buttonClassName="h-11 flex-none rounded-[10px] bg-white px-4 text-[14.5px] font-semibold text-gray-950 transition hover:bg-gray-100"
              errorClassName="mt-2 text-[13px] text-rose-300"
              successClassName="rounded-[10px] border border-white/15 bg-white/[0.07] px-4 py-3 text-[14.5px] font-semibold text-white"
              successLabel="You're on the list. We'll nudge you when it's time to upload."
            />
            <p className="ss-mono m-0 text-[12px] text-(--ink-muted-foreground)">
              Still waiting on the email? We&apos;ll remind you in three days.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(SWIPESTATS_ORGANIZATION_JSON_LD),
        }}
      />
      <ResearchBanner />
      <Hero />
      <Cited />
      <HowItWorks />
      <Funnel />
      <ProfileCompareBand />
      <Testimonials />
      <Research />
      <Faq />
      <FinalCta />
    </>
  );
}
