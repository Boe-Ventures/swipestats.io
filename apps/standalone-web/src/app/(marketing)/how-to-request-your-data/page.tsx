import type { Metadata } from "next";
import Link from "next/link";
import { withInternalUtm } from "@/lib/cta-links";
import { FaqList } from "../_components/FaqList";
import { ProviderGuides } from "./ProviderGuides";
import {
  DataRequestReminderSignup,
  TrackedDataRequestLink,
} from "./DataRequestAnalytics";

export const metadata: Metadata = {
  title: "How to Request Your Dating Data",
  description:
    "Step-by-step guides to download your data from Tinder, Hinge, Bumble, and Raya. Then turn it into personal insights with SwipeStats.",
  alternates: {
    canonical: "/how-to-request-your-data",
  },
  openGraph: {
    title: "How to Request Your Dating Data | SwipeStats",
    description:
      "Step-by-step guides to download your data from Tinder, Hinge, Bumble, and Raya. Then turn it into personal insights with SwipeStats.",
    url: "/how-to-request-your-data",
  },
};

const UPLOAD_HREF = "/upload";

/* ------------------------------------------------------------------ hero */

const flow = [
  {
    title: "Request your export",
    time: "~2 min",
    body: "Open your dating app or its website and submit a data request.",
  },
  {
    title: "Wait for the email",
    time: "24–48 hrs",
    body: "The app or support team emails your export. Tinder and Hinge are usually quick; Raya and Bumble can take longer.",
  },
  {
    title: "Upload to SwipeStats",
    time: "Instant · free",
    body: "Drop the file in. We strip your name, email and phone in your browser, then show your insights.",
  },
];

function Hero() {
  return (
    <section className="pt-[72px] pb-20 max-[720px]:pt-12 max-[720px]:pb-14">
      <div className="ss-wrap flex flex-col gap-14">
        <div className="flex flex-wrap items-end justify-between gap-x-16 gap-y-10">
          <div className="flex max-w-[820px] min-w-0 flex-[1_1_600px] flex-col gap-7">
            <p className="ss-label ss-label-rose">Get started · 3 steps</p>
            <h1 className="ss-display text-[clamp(48px,6vw,88px)]">
              Get your data out of the app.
            </h1>
          </div>
          <div className="flex min-w-0 flex-[0_1_400px] flex-col gap-5">
            <p className="ss-lede">
              Ask the app for an export, wait for the email, then drop the file
              into SwipeStats. Pick your app below for exactly where to tap.
            </p>
            <div className="flex flex-col items-start gap-2.5">
              <TrackedDataRequestLink
                event="upload"
                source="hero_existing_export"
                href={withInternalUtm(UPLOAD_HREF, {
                  medium: "data_request_hero",
                  campaign: "upload_data",
                  content: "upload",
                })}
                className="ss-link"
              >
                Already have your file? Skip to upload →
              </TrackedDataRequestLink>
              <TrackedDataRequestLink
                event="reminder"
                source="hero"
                href="#reminder"
                className="text-muted-foreground hover:text-foreground text-[15px] font-medium underline-offset-4 hover:underline"
              >
                Remind me when it arrives
              </TrackedDataRequestLink>
            </div>
          </div>
        </div>

        <ol className="ss-cells m-0 list-none grid-cols-1 p-0 md:grid-cols-3">
          {flow.map((step, i) => (
            <li key={step.title} className="flex flex-col gap-3.5 p-8">
              <div className="flex items-baseline justify-between gap-4">
                <p className="ss-mono text-primary m-0 text-[40px] font-medium">
                  {String(i + 1).padStart(2, "0")}
                </p>
                <span className="ss-mono text-muted-foreground text-[12px]">
                  {step.time}
                </span>
              </div>
              <h2 className="ss-heading text-[19px] leading-7">{step.title}</h2>
              <p className="ss-body">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ providers */

function Providers() {
  return (
    <section
      id="providers"
      className="border-border scroll-mt-20 border-t pt-24 pb-28 max-[720px]:py-16"
    >
      <div className="ss-wrap flex flex-col gap-10">
        <div className="flex max-w-[720px] flex-col gap-5">
          <p className="ss-label ss-label-rose">Choose your app</p>
          <h2 className="ss-title">Where to tap, app by app.</h2>
        </div>
        <ProviderGuides />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ privacy */

function Privacy() {
  return (
    <section className="ss-ink py-24 max-[720px]:py-16">
      <div className="ss-wrap flex flex-wrap items-center gap-x-24 gap-y-8">
        <div className="flex max-w-[560px] min-w-0 flex-[1_1_380px] flex-col gap-5">
          <p className="ss-label text-primary">Privacy</p>
          <h2 className="ss-title">Your name never reaches our servers.</h2>
        </div>
        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-4">
          <p className="ss-lede">
            Name, email, phone and username are stripped in your browser before
            anything is uploaded. Your profile is linked to a hashed anonymous
            ID, not your real identity. We&apos;re open source, so you can
            verify exactly how it works.
          </p>
          <a
            href="https://github.com/Boe-Ventures/swipestats.io"
            target="_blank"
            rel="noopener noreferrer"
            className="ss-link"
          >
            See the code ↗
          </a>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ unlocks */

const unlocks = [
  {
    title: "Your personal insights",
    body: "Swipe patterns, match rate, response times, and how you stack up against everyone else.",
    link: { label: "See a demo dashboard →", href: "/demo" },
  },
  {
    title: "Compare with friends",
    body: "Your profile becomes a shareable page. Send it to friends and compare your dating stats side by side.",
    link: { label: "How sharing works →", href: UPLOAD_HREF },
  },
  {
    title: "You power the research",
    body: "Anonymized and pooled, your data helps researchers, journalists, and creators study how modern dating works.",
    link: { label: "Explore the research →", href: "/research" },
  },
];

function Unlocks() {
  return (
    <section className="py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-col gap-12">
        <div className="flex max-w-[720px] flex-col gap-5">
          <p className="ss-label ss-label-rose">What your data unlocks</p>
          <h2 className="ss-title">One file, three ways to use it.</h2>
        </div>
        <div className="ss-cells grid-cols-1 md:grid-cols-3">
          {unlocks.map((card) => (
            <div key={card.title} className="flex flex-col gap-3 p-8">
              <h3 className="ss-heading text-[19px] leading-7">{card.title}</h3>
              <p className="ss-body">{card.body}</p>
              <Link href={card.link.href} className="ss-link mt-auto text-sm">
                {card.link.label}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ faq */

const faqs: { q: string; a: React.ReactNode }[] = [
  {
    q: "How long does it take to get my data?",
    a: "Tinder and Hinge usually email your export within 24–48 hours. Raya is handled manually and can take days or weeks, while Bumble can take up to 30 days. We recommend requesting it now and setting a reminder so you don't forget to come back.",
  },
  {
    q: "Is it safe to upload my data to SwipeStats?",
    a: "Yes. Direct identifiers (your name, email, phone, and username) are stripped in your browser before anything is sent to us. Your profile is linked to a hashed anonymous ID, never your real identity. We're fully open source, so you can audit exactly what happens.",
  },
  {
    q: "What file format will I receive?",
    a: (
      <>
        Each app sends a data export: Tinder delivers a{" "}
        <code className="border-border bg-muted text-foreground rounded-[5px] border px-1.5 py-px font-mono text-[0.85em]">
          tinder.json
        </code>{" "}
        file inside a ZIP, and Hinge, Bumble, and Raya send similar structured
        exports. You don&apos;t need to open or edit anything; just upload the
        file you receive and SwipeStats handles the rest.
      </>
    ),
  },
  {
    q: "I deleted my account. Can I still get my data?",
    a: "Often yes. Tinder lets you request data through its contact form even after deletion. Bumble, however, may not be able to retrieve data for profiles deleted more than 28 days ago. Request as soon as possible to be safe.",
  },
  {
    q: "Which apps does SwipeStats support?",
    a: "Tinder, Hinge, and Raya are fully supported today. Bumble support is coming soon. Join the waitlist below and we'll notify you the moment it's ready. Want another app? Let us know and we'll prioritize it.",
  },
  {
    q: "Does it cost anything?",
    a: (
      <>
        Requesting your data from the apps is free, and uploading it to
        SwipeStats to see your personal insights is free too. Researchers who
        want to license the anonymized, aggregated dataset can do so on our{" "}
        <Link
          href={withInternalUtm("/research", {
            medium: "data_request_faq",
            campaign: "research_datasets",
            content: "research",
          })}
          className="ss-link"
        >
          research page
        </Link>
        .
      </>
    ),
  },
];

function Faq() {
  return (
    <section
      id="faq"
      className="border-border border-t pt-24 pb-28 max-[720px]:py-16"
    >
      <div className="ss-wrap flex flex-wrap gap-x-24 gap-y-12">
        <div className="flex max-w-[380px] flex-[1_1_300px] flex-col gap-5">
          <p className="ss-label ss-label-rose">FAQ</p>
          <h2 className="ss-title">Requesting your data, explained.</h2>
        </div>
        <div className="min-w-0 flex-[2_1_520px]">
          <FaqList items={faqs} />
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ reminder */

function Reminder() {
  return (
    <section id="reminder" className="scroll-mt-20 pb-28 max-[720px]:pb-16">
      <div className="ss-wrap">
        <div className="ss-ink dark flex flex-wrap items-end justify-between gap-x-12 gap-y-8 rounded-[28px] p-[clamp(40px,6vw,80px)] max-[720px]:p-7">
          <div className="flex max-w-[620px] min-w-0 flex-[1_1_480px] flex-col gap-4">
            <p className="ss-label">Don&apos;t lose track</p>
            <h2 className="ss-display text-[clamp(40px,5vw,68px)]">
              Waiting on the email? We&apos;ll nudge you.
            </h2>
            <p className="ss-lede">
              Tinder and Hinge usually take a day or two. Raya and Bumble are
              manual and may take longer. Leave your email and we&apos;ll remind
              you when it&apos;s time to come back and upload.
            </p>
          </div>
          <div className="flex min-w-0 flex-[0_1_420px] flex-col gap-4">
            <DataRequestReminderSignup />
            <TrackedDataRequestLink
              event="upload"
              source="final_cta"
              href={withInternalUtm(UPLOAD_HREF, {
                medium: "data_request_final",
                campaign: "upload_data",
                content: "upload",
              })}
              className="ss-link text-[15px]"
            >
              Already got it? Upload your data →
            </TrackedDataRequestLink>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function HowToRequestYourDataPage() {
  return (
    <>
      <Hero />
      <Providers />
      <Privacy />
      <Unlocks />
      <Faq />
      <Reminder />
    </>
  );
}
