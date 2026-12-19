import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, Download } from "lucide-react";

import { cn } from "@/components/ui/lib/utils";
import { CtaBand } from "../_components/CtaBand";
import { FaqList } from "../_components/FaqList";
import { marketingButton } from "../_components/marketing-ui";
import { marketingOgImage } from "@/lib/og-images";

const SAMPLE_DOWNLOAD = "/downloads/swipestats-demo-dataset.jsonl.zip";
const CONTACT_HREF =
  "mailto:kris@swipestats.io?subject=AI%20training%20data%20inquiry";

const ogImage = marketingOgImage({
  title: "Real human interaction data for AI",
  subtitle:
    "Consent-based dating-app behavior and conversation data for training and evaluation.",
  path: "/ai-training-data",
  screenshot: "/images/og/screenshots/research.jpg",
});

export const metadata: Metadata = {
  title: "AI Training & Evaluation Data",
  description:
    "Custom, consent-based dating-app datasets for conversational AI training, domain evaluation, social reasoning, and safety work.",
  alternates: { canonical: "/ai-training-data" },
  openGraph: {
    title: "AI Training & Evaluation Data | SwipeStats",
    description:
      "Real human interaction data with documented provenance, privacy controls, and custom licensing.",
    url: "/ai-training-data",
    images: [
      {
        url: ogImage,
        width: 1200,
        height: 630,
        alt: "SwipeStats AI training and evaluation dataset",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Real Human Interaction Data for AI",
    description:
      "Custom datasets for conversational post-training and evaluation.",
    images: [ogImage],
  },
};

/* ---------------------------------------------------------------- hero */

/** Token colours for the JSONL card. The card is ink in both themes. */
function K({ children }: { children: string }) {
  return (
    <span className="text-[oklch(0.78_0.12_13)]">&quot;{children}&quot;</span>
  );
}
function V({ children }: { children: React.ReactNode }) {
  return <span className="text-[oklch(0.85_0.1_168)]">{children}</span>;
}
function C({ children }: { children: string }) {
  return (
    <span className="text-(--ink-muted-foreground) italic">{children}</span>
  );
}

const recordFacts = [
  ["Source", "GDPR exports"],
  ["Format", "JSONL"],
  ["PII", "Redacted"],
  ["License", "Custom"],
];

/** One conversation record, trimmed to the fields a model team scopes. */
function HeroRecordCard() {
  return (
    <div className="ss-ink min-w-0 flex-[1_1_440px] overflow-hidden rounded-[20px]">
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-(--ink-border) px-5 py-3.5">
        <span className="ss-mono text-[12px] text-(--ink-muted-foreground)">
          custom-ai-dataset.jsonl
        </span>
        <span className="ss-mono text-[12px] text-(--ink-muted-foreground)">
          approved fields · sample record
        </span>
      </div>
      <pre className="ss-mono m-0 overflow-x-auto px-6 py-5 text-[13px] leading-[1.75] [tab-size:2]">
        {"{\n  "}
        <K>profile</K>
        {": { "}
        <K>ageAtUpload</K>: <V>27</V>, <K>country</K>: <V>&quot;NO&quot;</V>
        {" },\n  "}
        <K>conversation</K>
        {": {\n    "}
        <K>primaryLanguage</K>: <V>&quot;en&quot;</V>
        {",\n    "}
        <K>totalMessageCount</K>: <V>18</V>
        {",\n    "}
        <K>responseTimeMedianSeconds</K>: <V>420</V>
        {",\n    "}
        <K>messages</K>
        {": [\n      { "}
        <K>order</K>: <V>1</V>, <K>messageType</K>: <V>&quot;TEXT&quot;</V>
        {",\n        "}
        <K>content</K>: <V>&quot;Hi [NAME], climbing at [PLACE]?&quot;</V>
        {" },\n      "}
        <C>{"/* +17 more, in order with timestamps */"}</C>
        {"\n    ]\n  }\n}"}
      </pre>
      <dl className="m-0 grid grid-cols-2 gap-px border-t border-(--ink-border) bg-(--ink-border) sm:grid-cols-4">
        {recordFacts.map(([label, value]) => (
          <div
            key={label}
            className="flex flex-col gap-1 bg-(--ink) px-5 py-3.5"
          >
            <dt className="ss-mono text-[11px] tracking-[0.08em] text-(--ink-muted-foreground) uppercase">
              {label}
            </dt>
            <dd className="m-0 text-[13px] font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Hero() {
  return (
    <section className="pt-[72px] pb-16 max-[720px]:pt-12">
      <div className="ss-wrap flex flex-wrap items-center gap-14">
        <div className="flex max-w-[640px] min-w-0 flex-[1_1_480px] flex-col gap-7">
          <p className="ss-label ss-label-rose">
            AI training &amp; evaluation data
          </p>
          <h1 className="ss-display text-[clamp(40px,4.6vw,64px)]">
            Real human interaction data for models that need social context.
          </h1>
          <p className="ss-lede">
            Custom datasets built from consent-based dating-app exports, with
            profile context, longitudinal behavior, conversation structure, and
            approved redacted text.
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href={CONTACT_HREF}
              className={marketingButton({ variant: "primary", size: "lg" })}
            >
              Discuss your dataset
              <ArrowRight className="h-4 w-4" aria-hidden />
            </a>
            <Link
              href={SAMPLE_DOWNLOAD}
              target="_blank"
              className={marketingButton({ variant: "ghost", size: "lg" })}
            >
              <Download className="h-4 w-4" aria-hidden />
              Download sample
            </Link>
          </div>
          <p className="ss-mono text-muted-foreground m-0 max-w-[560px] text-[12.5px] leading-5">
            Model-training and evaluation rights are scoped through a custom
            agreement. Field availability depends on the approved use case.
          </p>
        </div>
        <HeroRecordCard />
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- stats */

const stats = [
  { label: "Profiles", value: "12,000+" },
  { label: "Swipes", value: "490M" },
  { label: "Matches", value: "5.5M" },
  { label: "Messages", value: "15M" },
];

function Stats() {
  return (
    <section className="pb-24 max-[720px]:pb-16">
      <div className="ss-wrap">
        <div className="ss-cells grid-cols-2 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="flex flex-col gap-3 p-7 max-sm:p-5">
              <p className="ss-label">{s.label}</p>
              <p className="ss-num m-0 text-[34px] sm:text-[52px]">{s.value}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- use cases */

const useCases = [
  {
    eyebrow: "Post-training",
    title: "Adapt models to real social conversation",
    body: "Use naturally occurring dialogue structure, message direction, timing, and language context to develop systems that handle human conversation with more nuance.",
  },
  {
    eyebrow: "Evaluation",
    title: "Build domain-specific tests",
    body: "Create held-out evaluations for social reasoning, conversation continuity, ambiguous intent, and privacy-preserving behavior in a high-context domain.",
  },
  {
    eyebrow: "Trust & safety",
    title: "Study sensitive interaction patterns",
    body: "Develop approved datasets for moderation, redaction, and safety research with explicit provenance and a documented handling boundary.",
  },
  {
    eyebrow: "Behavior modeling",
    title: "Connect language to longitudinal context",
    body: "Pair conversation structure with activity, match history, response timing, and profile context for richer modeling and analysis.",
  },
];

function UseCases() {
  return (
    <section className="ss-ink dark py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-col gap-12">
        <div className="flex flex-wrap items-end justify-between gap-x-16 gap-y-6">
          <div className="flex max-w-[640px] flex-col gap-5">
            <p className="ss-label ss-label-rose">Built for model teams</p>
            <h2 className="ss-title">A domain dataset with real context.</h2>
          </div>
          <p className="ss-body max-w-[440px]">
            SwipeStats supports custom training and evaluation work where
            conversational structure, provenance, and behavioral context matter.
          </p>
        </div>
        <div className="ss-cells grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {useCases.map((c) => (
            <article
              key={c.eyebrow}
              className="flex flex-col gap-3 p-8 max-sm:p-6"
            >
              <p className="ss-label">{c.eyebrow}</p>
              <h3 className="ss-heading text-[19px] leading-7">{c.title}</h3>
              <p className="ss-body flex-1">{c.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- layers */

const layers = [
  {
    title: "Profile context",
    fields: "Age, geography, interests, preferences, and account history.",
  },
  {
    title: "Longitudinal behavior",
    fields:
      "Daily usage, swipes, matches, activity windows, and response timing.",
  },
  {
    title: "Conversation structure",
    fields:
      "Message order, direction, language, duration, and engagement metadata.",
  },
  {
    title: "Approved text fields",
    fields: "Redacted profile and message text where the engagement allows it.",
  },
];

function Layers() {
  return (
    <section className="py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-wrap gap-x-24 gap-y-12">
        <div className="flex max-w-[420px] min-w-0 flex-[1_1_320px] flex-col gap-5">
          <p className="ss-label ss-label-rose">Dataset layers</p>
          <h2 className="ss-title">Scope the fields around the objective.</h2>
          <p className="ss-body">
            Every delivery begins with a field review. The resulting schema
            includes the minimum data required for the approved training or
            evaluation workflow.
          </p>
          <Link href={SAMPLE_DOWNLOAD} target="_blank" className="ss-link">
            Inspect the public sample →
          </Link>
        </div>
        <dl className="m-0 flex min-w-0 flex-[2_1_520px] flex-col">
          {layers.map((layer, i) => (
            <div
              key={layer.title}
              className="border-border flex flex-wrap items-baseline gap-x-6 gap-y-2 border-t py-[22px] last:border-b"
            >
              <dt className="flex w-[260px] items-baseline gap-5 text-[17px] font-semibold tracking-[-0.01em]">
                <span className="ss-mono text-primary text-[13px] font-normal">
                  {String(i + 1).padStart(2, "0")}
                </span>
                {layer.title}
              </dt>
              <dd className="ss-body m-0 min-w-0 flex-[1_1_240px]">
                {layer.fields}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- governance */

const safeguards = [
  "Source data comes from user-submitted official dating-app exports",
  "Pseudonymous identifiers replace platform and account identifiers",
  "PII-redacted fields are used for standard text deliveries",
  "Allowed model uses, retention, and redistribution are defined in writing",
  "Dataset limitations and field coverage accompany the delivery",
];

function Governance() {
  return (
    <section className="ss-ink dark py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-wrap gap-x-24 gap-y-12">
        <div className="flex max-w-[480px] min-w-0 flex-[1_1_320px] flex-col gap-5">
          <p className="ss-label ss-label-rose">Provenance &amp; governance</p>
          <h2 className="ss-title">
            A documented boundary for sensitive human context.
          </h2>
          <p className="ss-body">
            Dating conversations need a higher handling standard. We scope each
            engagement around provenance, privacy controls, intended model use,
            and delivery requirements.
          </p>
        </div>
        <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-6">
          <ul className="m-0 flex list-none flex-col p-0">
            {safeguards.map((item) => (
              <li
                key={item}
                className="flex gap-4 border-t border-(--ink-border) py-[18px] last:border-b"
              >
                <Check
                  className="text-primary mt-1 size-[18px] flex-none"
                  aria-hidden
                />
                <span className="text-[16px] leading-[26px]">{item}</span>
              </li>
            ))}
          </ul>
          <p className="ss-body text-[14px] leading-[22px]">
            Final suitability, legal terms, and security requirements are
            reviewed for each customer and intended model use.
          </p>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- process */

const steps = [
  {
    title: "Define the model objective",
    body: "Share the intended training, evaluation, safety, or research workflow.",
  },
  {
    title: "Review fields and coverage",
    body: "We confirm available cohorts, languages, time ranges, text fields, and sample size.",
  },
  {
    title: "Agree the data boundary",
    body: "The license records permitted model uses, retention, security, and redistribution terms.",
  },
  {
    title: "Receive a documented export",
    body: "Delivery includes versioned JSONL, a schema guide, coverage notes, and citation metadata.",
  },
];

function Process() {
  return (
    <section className="py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-col gap-12">
        <div className="flex max-w-[720px] flex-col gap-5">
          <p className="ss-label ss-label-rose">Custom delivery</p>
          <h2 className="ss-title">From model objective to usable dataset.</h2>
        </div>
        <div className="ss-cells grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, i) => (
            <div
              key={step.title}
              className="flex flex-col gap-4 p-8 max-sm:p-6 lg:min-h-60"
            >
              <p className="ss-mono text-primary m-0 text-[44px] font-medium">
                {String(i + 1).padStart(2, "0")}
              </p>
              <h3 className="ss-heading text-[19px] leading-7">{step.title}</h3>
              <p className="ss-body">{step.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- faq */

const faqs = [
  {
    q: "Can we use the data to train or fine-tune a model?",
    a: "Potentially. AI training and evaluation are licensed through a custom agreement that names the approved model use, fields, retention period, and redistribution boundary.",
  },
  {
    q: "Does the dataset include conversation text?",
    a: "Conversation structure and derived metrics are broadly available. Redacted message text can be considered for approved custom engagements after a field and privacy review.",
  },
  {
    q: "Does a delivery contain raw personal information?",
    a: "Standard text deliveries use redacted fields and pseudonymous identifiers. The final schema and handling requirements are documented before delivery.",
  },
  {
    q: "Can we request a particular cohort or language?",
    a: "Yes, subject to coverage and privacy thresholds. We inventory the requested slice before confirming a dataset size or delivery date.",
  },
];

function Faq() {
  return (
    <section
      id="faq"
      className="border-border scroll-mt-20 border-t py-28 max-[720px]:py-16"
    >
      <div className="ss-wrap flex flex-wrap gap-x-24 gap-y-12">
        <div className="flex max-w-[380px] min-w-0 flex-[1_1_300px] flex-col gap-5">
          <p className="ss-label ss-label-rose">FAQ</p>
          <h2 className="ss-title">Before you scope a dataset.</h2>
          <p className="ss-body">
            Something else?{" "}
            <a href={CONTACT_HREF} className="ss-link">
              Talk to us
            </a>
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

/* ---------------------------------------------------------------- final cta */

function FinalCta() {
  return (
    <section className="pb-28 max-[720px]:pb-16">
      <div className="ss-wrap">
        <CtaBand
          center
          bars
          eyebrow="Custom AI datasets"
          title="Bring us the model objective."
          lead="We’ll confirm the available fields, privacy boundary, sample size, and licensing path for your training or evaluation work."
          actions={
            <>
              <a
                href={CONTACT_HREF}
                className={marketingButton({ variant: "primary", size: "lg" })}
              >
                Discuss your dataset
              </a>
              <Link
                href="/research"
                className={cn(
                  marketingButton({ variant: "bare", size: "lg" }),
                  "border border-white/20 bg-white/5 hover:bg-white/10",
                )}
              >
                Explore all research data
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </>
          }
        />
      </div>
    </section>
  );
}

export default function AITrainingDataPage() {
  return (
    <>
      <Hero />
      <Stats />
      <UseCases />
      <Layers />
      <Governance />
      <Process />
      <Faq />
      <FinalCta />
    </>
  );
}
