import type { Metadata } from "next";
import Link from "next/link";
import { AppLogo, AppName } from "@/components/AppLogo";
import { withInternalUtm } from "@/lib/cta-links";
import { ArrowRight, Check, Database, Upload } from "lucide-react";
import { marketingButton } from "./_components/marketing-ui";
import { AboutBand } from "./_components/AboutBand";
import { FaqList } from "./_components/FaqList";
import { HeroDashboard } from "./_components/HeroDashboard";
import { UploadCtaBand } from "./_components/UploadCtaBand";
import { ProfileCompareBand } from "./_components/ProfileCompareBand";
import { PlusPricingCard } from "./_components/PlusPricingCard";
import { PublishedWorkGrid } from "./research/PublishedWork";
// Research banner hidden for now: the hero stays to one message.
// import { ResearchBanner } from "./ResearchBanner";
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
const UPLOAD = "/upload";
/* ----------------------------------------------------------------- hero */

function Hero() {
  return (
    <section className="pt-16 pb-24 max-[720px]:pb-16 sm:pt-[88px]">
      <div className="mx-auto max-w-[1280px] px-5 md:px-8">
        <div className="mx-auto flex max-w-[980px] flex-col items-center gap-7 text-center">
          <p className="ss-label ss-label-rose">Your dating data, as charts</p>
          {/* Backup: render <HeroHeadlineRotating /> here for the rotating
              Tinder/Hinge/Bumble typewriter variant (_components/HeroHeadlineRotating). */}
          <h1 className="ss-display">Is it you, or is it the app?</h1>
          <p className="ss-lede max-w-[600px]">
            Upload your <AppName app="tinder" />, <AppName app="hinge" /> or{" "}
            <AppName app="raya" /> export. See every swipe, match and message as
            charts, and where you rank among people like you.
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

        <div id="demo" className="mt-14 scroll-mt-28">
          <HeroDashboard />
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
      <div className="ss-wrap flex flex-col gap-4 py-7 xl:flex-row xl:items-center xl:gap-12">
        <p className="ss-label flex-none">Cited and covered</p>
        <ul className="grid flex-1 gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-4 xl:flex xl:justify-between">
          {cited.map(({ label, href }) => {
            const external = href.startsWith("http");
            return (
              <li key={label}>
                <a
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
              </li>
            );
          })}
        </ul>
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
    body: "Drop the file in as it is. You get a hashed ID, no account needed.",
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

const requestGuides = [
  { app: "tinder", name: "Tinder", time: "24 to 48 hours" },
  { app: "hinge", name: "Hinge", time: "24 to 48 hours" },
  { app: "raya", name: "Raya", time: "By email, timing varies" },
  { app: "bumble", name: "Bumble", time: "Up to 30 days" },
] as const;

/** Step one is the hard part, so each app links straight to its guide. */
function RequestYourData() {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-x-14 gap-y-6">
        <div className="flex max-w-[620px] flex-col gap-3">
          <h3 className="ss-heading text-[30px] leading-9">
            Start by requesting your data
          </h3>
          <p className="ss-body">
            The app emails you a file. Pick yours to see where to tap.
          </p>
        </div>
        <Link
          href={withInternalUtm(HOW_TO, {
            medium: "homepage_how_it_works",
            campaign: "upload_data",
            content: "request_instructions",
          })}
          className={marketingButton({ variant: "primary", size: "lg" })}
        >
          How to request your data
        </Link>
      </div>
      <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-4">
        {requestGuides.map(({ app, name, time }) => (
          <li key={app}>
            <Link
              href={`${withInternalUtm(HOW_TO, {
                medium: "homepage_how_it_works",
                campaign: "upload_data",
                content: `request_${app}`,
              })}#${app}`}
              className="group border-ink-border bg-ink-foreground/5 hover:bg-ink-foreground/10 flex items-center gap-4 rounded-2xl border p-5 transition"
            >
              <AppLogo app={app} className="size-11 rounded-xl" />
              <span className="min-w-0 flex-1">
                <span className="text-foreground block text-[17px] font-semibold tracking-[-0.01em]">
                  {name}
                </span>
                <span className="text-muted-foreground block text-sm">
                  {time}
                </span>
              </span>
              <ArrowRight
                aria-hidden
                className="text-primary size-4 shrink-0 transition group-hover:translate-x-0.5"
              />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function HowItWorks() {
  return (
    <section id="how-it-works" className="ss-ink dark py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-col gap-14">
        <div className="flex max-w-[720px] flex-col gap-5">
          <p className="ss-label ss-label-rose">How it works</p>
          <h2 className="ss-title">100% anonymous, in four steps.</h2>
          <p className="ss-lede">
            Your name, email and phone number are removed in your browser before
            anything is uploaded.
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
        <RequestYourData />
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- profile compare */

/* ----------------------------------------------------------------- testimonials */

// Real, linked coverage in place of testimonials: the same sourced cards the
// Research page shows.
function InTheNews() {
  return (
    <section className="ss-ink dark py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-col gap-12">
        <div className="flex flex-wrap items-end justify-between gap-x-16 gap-y-6">
          <div className="flex max-w-[720px] flex-col gap-5">
            <p className="ss-label ss-label-rose">In the news</p>
            <h2 className="ss-title">
              Cited by researchers, journalists and YouTubers.
            </h2>
          </div>
          <Link
            href={withInternalUtm("/research", {
              medium: "homepage_press",
              campaign: "research_datasets",
              content: "see_all",
            })}
            className="ss-link"
          >
            How researchers use the data →
          </Link>
        </div>
        <PublishedWorkGrid label={false} />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ pricing */

function Pricing() {
  return (
    <section id="pricing" className="scroll-mt-24 py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-col gap-10">
        <div className="mx-auto flex max-w-[640px] flex-col items-center gap-5 text-center">
          <p className="ss-label ss-label-rose">Pricing</p>
          <h2 className="ss-title">Free to start. Plus when you want more.</h2>
          <p className="ss-body">
            Your upload and every chart are free, with no account. SwipeStats+
            adds the comparisons, the rankings and an AI review of your profile.
          </p>
        </div>

        <PlusPricingCard />

        <Link
          href={withInternalUtm("/research", {
            medium: "homepage_pricing",
            campaign: "research_datasets",
            content: "researcher_row",
          })}
          className="group border-border bg-card hover:bg-muted mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-3xl border px-7 py-[22px] transition-colors"
        >
          <span className="flex items-center gap-4">
            <span className="border-border text-muted-foreground grid size-10 flex-none place-items-center rounded-full border">
              <Database aria-hidden className="size-[18px]" />
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-[17px] font-bold tracking-[-0.01em]">
                Researcher or journalist?
              </span>
              <span className="text-muted-foreground text-[14px]">
                12,000+ anonymized profiles as datasets, from $99.
              </span>
            </span>
          </span>
          <span className={marketingButton({ variant: "ghost" })}>
            Explore research data
          </span>
        </Link>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- faq */

const faqs = [
  {
    q: "Is my data actually anonymous?",
    a: "Yes. Your name, email, phone and username are stripped in your browser before anything is uploaded. Your profile gets a hashed ID instead. The code is open source, so you can check.",
  },
  {
    q: "What kind of insights can I gain?",
    a: "Your swipe patterns, match rates, response times, ghosting, and how you compare to thousands of others across your whole dating history.",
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
        <div className="flex max-w-[380px] flex-[1_1_300px] flex-col gap-5 self-start lg:sticky lg:top-28">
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

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(SWIPESTATS_ORGANIZATION_JSON_LD),
        }}
      />
      {/* <ResearchBanner /> */}
      <Hero />
      <Cited />
      <HowItWorks />
      <ProfileCompareBand />
      <InTheNews />
      <Pricing />
      <AboutBand />
      <Faq />
      <UploadCtaBand
        label="Free · No account needed"
        title="Your swipes, explained."
        medium="home_final_cta"
        campaign="upload_data"
      />
    </>
  );
}
