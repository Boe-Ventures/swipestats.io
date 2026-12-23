import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, Download } from "lucide-react";

import { CtaSplit } from "../_components/CtaSplit";
import { DataPaths } from "../_components/DataPaths";
import { FaqList } from "../_components/FaqList";
import { marketingButton } from "../_components/marketing-ui";
import { marketingOgImage } from "@/lib/og-images";

const SAMPLE_DOWNLOAD = "/downloads/swipestats-demo-dataset.jsonl.zip";
const CONTACT_HREF =
  "mailto:kris@swipestats.io?subject=AI%20training%20data%20inquiry";

const ogImage = marketingOgImage({
  title: "Real dating behavior for AI",
  subtitle:
    "One JSON line per person: profile, daily activity and computed metrics. Redacted messages on request.",
  path: "/ai-training-data",
  screenshot: "/images/og/screenshots/research.jpg",
});

export const metadata: Metadata = {
  title: "AI Training & Evaluation Data",
  description:
    "Consent-based dating-app data for fine-tuning, evals and agents: one JSON line per person with profile, daily activity and computed metrics. Redacted messages on request.",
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

/** Token colours for the code cards. The cards are ink in both themes. */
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
  ["Text", "On request"],
  ["License", "AI use"],
];

/** One person's record, trimmed for the card. Field names match the export. */
function HeroRecordCard() {
  return (
    <div className="ss-ink min-w-0 flex-[1_1_440px] overflow-hidden rounded-[20px]">
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-(--ink-border) px-5 py-3.5">
        <span className="ss-mono text-[12px] text-(--ink-muted-foreground)">
          swipestats.jsonl
        </span>
        <span className="ss-mono text-[12px] text-(--ink-muted-foreground)">
          one line per person
        </span>
      </div>
      <pre className="ss-mono m-0 overflow-x-auto px-6 py-5 text-[13px] leading-[1.75] [tab-size:2]">
        {"{\n  "}
        <K>type</K>: <V>&quot;profile&quot;</V>
        {",\n  "}
        <K>profile</K>
        {": { "}
        <K>ageAtUpload</K>: <V>27</V>, <K>city</K>: <V>&quot;Oslo&quot;</V>
        {", "}
        <C>{"/* +26 */"}</C>
        {" },\n  "}
        <K>meta</K>
        {": { "}
        <K>matchRate</K>: <V>0.12</V>, <K>ghostedCount</K>: <V>41</V>
        {", "}
        <C>{"/* +22 */"}</C>
        {" },\n  "}
        <K>usage</K>
        {": [\n    { "}
        <K>dateStampRaw</K>: <V>&quot;2024-03-02&quot;</V>, <K>swipeLikes</K>:{" "}
        <V>13</V>, <K>matches</K>: <V>2</V>
        {" },\n    "}
        <C>{"/* one row per active day, often years */"}</C>
        {"\n  ],\n  "}
        <K>matchCount</K>: <V>412</V>
        {"\n}"}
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
            Real dating behavior, one JSON line per person.
          </h1>
          <p className="ss-lede">
            Each line is one person&apos;s history on a dating app: their
            profile, years of daily swipes and matches, and computed
            conversation metrics. Redacted messages are available on request.
            Load the file, give it to your model, and let it work out what
            matters.
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href={CONTACT_HREF}
              className={marketingButton({ variant: "primary", size: "lg" })}
            >
              Get an AI license
              <ArrowRight className="h-4 w-4" aria-hidden />
            </a>
            <Link
              href={SAMPLE_DOWNLOAD}
              target="_blank"
              className={marketingButton({ variant: "ghost", size: "lg" })}
            >
              <Download className="h-4 w-4" aria-hidden />
              Download the sample
            </Link>
          </div>
          <p className="ss-mono text-muted-foreground m-0 max-w-[560px] text-[12.5px] leading-5">
            Training and evaluation need an AI license. The research tiers cover
            analysis and publishing.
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
    eyebrow: "Fine-tuning",
    title: "Teach a model how people actually date",
    body: "Train a coach or assistant on real openers, reply timing and conversations that went somewhere, instead of what people say they do in surveys.",
  },
  {
    eyebrow: "Evals",
    title: "Test against real outcomes",
    body: "Hold out profiles and check your model: can it predict a match rate, spot a conversation about to die, or write an opener that gets a reply?",
  },
  {
    eyebrow: "Simulation",
    title: "Seed synthetic users from real ones",
    body: "Give simulated daters the swipe rhythm, pickiness and messaging habits of real people, so product tests behave like a real market.",
  },
  {
    eyebrow: "Agents",
    title: "Put a person in the context window",
    body: "A record is one person's structured history. Hand it to an agent and ask what is going on, or what they should change.",
  },
];

function UseCases() {
  return (
    <section className="ss-ink dark py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-col gap-12">
        <div className="flex flex-wrap items-end justify-between gap-x-16 gap-y-6">
          <div className="flex max-w-[640px] flex-col gap-5">
            <p className="ss-label ss-label-rose">What teams build</p>
            <h2 className="ss-title">Behavior you can&apos;t scrape.</h2>
          </div>
          <p className="ss-body max-w-[440px]">
            Dating apps never publish this. Each record comes from a person who
            requested their own data from the app and chose to share it.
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

/* ---------------------------------------------------------------- record */

const layers = [
  {
    key: "profile",
    fields:
      "Age, gender, location, interests, education level, job title and the age and gender filters they searched with.",
  },
  {
    key: "meta",
    fields:
      "Computed totals and rates: likes, passes, matches, match rate, messages sent and received, response time, ghosting.",
  },
  {
    key: "usage[]",
    fields:
      "One row per active day: app opens, likes, passes, matches and messages, often across several years.",
  },
  {
    key: "matchCount",
    fields: "How many matches the record covers.",
  },
  {
    key: "messages[]",
    fields:
      "On request: the uploader's messages to each match, in order with timestamps. Names, numbers, handles and places are replaced with tags like [NAME].",
  },
];

function Record() {
  return (
    <section className="py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-wrap gap-x-24 gap-y-12">
        <div className="flex max-w-[420px] min-w-0 flex-[1_1_320px] flex-col gap-5">
          <p className="ss-label ss-label-rose">What&apos;s in a line</p>
          <h2 className="ss-title">You get the whole record.</h2>
          <p className="ss-body">
            No field picking up front. Every line has the same four parts, so
            you can stream the file straight into a training job or a prompt.
          </p>
          <Link href={SAMPLE_DOWNLOAD} target="_blank" className="ss-link">
            Open the free sample →
          </Link>
        </div>
        <dl className="m-0 flex min-w-0 flex-[2_1_520px] flex-col">
          {layers.map((layer) => (
            <div
              key={layer.key}
              className="border-border flex flex-wrap items-baseline gap-x-6 gap-y-2 border-t py-[22px] last:border-b"
            >
              <dt className="ss-mono text-primary w-[160px] text-[15px]">
                {layer.key}
              </dt>
              <dd className="ss-body m-0 min-w-0 flex-[1_1_280px]">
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
  "Every record starts as an official data export the person requested and uploaded",
  "Platform and account IDs are replaced with hashed ones",
  "Message text is on request and redacted before delivery; photos, account links, bios, birth dates, employers and schools are left out",
  "The license says which models you may train, how long you keep the data and who else may see it",
];

function Governance() {
  return (
    <section className="ss-ink dark py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-wrap gap-x-24 gap-y-12">
        <div className="flex max-w-[480px] min-w-0 flex-[1_1_320px] flex-col gap-5">
          <p className="ss-label ss-label-rose">Where it comes from</p>
          <h2 className="ss-title">
            Shared on purpose, cleaned before export.
          </h2>
          <p className="ss-body">
            Dating conversations are personal, so the rules are written down
            before you get a file.
          </p>
        </div>
        <ul className="m-0 flex min-w-0 flex-[1_1_480px] list-none flex-col p-0">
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
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- process */

const steps = [
  {
    title: "Try the sample",
    body: "One free record with the same schema as the full export. Point your pipeline at it.",
  },
  {
    title: "Tell us what you're building",
    body: "One email: the model, the use and roughly how much data. We reply with terms and a price.",
  },
  {
    title: "Get the full file",
    body: "Versioned JSONL, a schema guide and a citation line. Newer data whenever you want a refresh.",
  },
];

function Process() {
  return (
    <section className="py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-col gap-12">
        <div className="flex max-w-[720px] flex-col gap-5">
          <p className="ss-label ss-label-rose">How it works</p>
          <h2 className="ss-title">From sample to training run.</h2>
        </div>
        <div className="ss-cells grid-cols-1 sm:grid-cols-3">
          {steps.map((step, i) => (
            <div
              key={step.title}
              className="flex flex-col gap-4 p-8 max-sm:p-6 lg:min-h-56"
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
    q: "Can we train or fine-tune a model on it?",
    a: "Yes, with an AI license. The research tiers cover analysis and publishing; training, fine-tuning and evals need the AI license, which names the models, how long you keep the data and who else may see it.",
  },
  {
    q: "Do we have to choose fields?",
    a: "No. You get the whole record for every person. If you would rather leave something out, tell us and we will drop it from your export.",
  },
  {
    q: "Is there message text?",
    a: "On request. We can add the uploader's messages to each match, in order with timestamps. Names, phone numbers, social handles and places are replaced with tags like [NAME] before delivery.",
  },
  {
    q: "What personal information is left out?",
    a: "Photos, account links, bios, birth dates, employers and schools are excluded, and platform and account IDs are replaced with hashed ones.",
  },
  {
    q: "Can we ask for a particular group or language?",
    a: "Yes, as long as there is enough data for it. We check what is available before confirming a size or delivery date.",
  },
];

function Faq() {
  return (
    <section
      id="faq"
      className="border-border scroll-mt-20 border-t py-28 max-[720px]:py-16"
    >
      <div className="ss-wrap flex flex-wrap gap-x-24 gap-y-12">
        <div className="flex max-w-[380px] min-w-0 flex-[1_1_300px] flex-col gap-5 self-start lg:sticky lg:top-28">
          <p className="ss-label ss-label-rose">FAQ</p>
          <h2 className="ss-title">Before you train on it.</h2>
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

/** The whole pitch in four lines of Python. */
function LoadSnippet() {
  return (
    <div className="ss-ink border-ink-border w-full max-w-[560px] overflow-hidden rounded-[20px] border bg-[color-mix(in_oklch,var(--ink-foreground)_5%,var(--ink))] shadow-[0_24px_64px_-20px_oklch(0_0_0/.5)]">
      <div className="border-b border-(--ink-border) px-5 py-3.5">
        <span className="ss-mono text-[12px] text-(--ink-muted-foreground)">
          train.py
        </span>
      </div>
      <pre className="ss-mono m-0 overflow-x-auto px-6 py-5 text-[13px] leading-[1.8]">
        <V>import</V>
        {" json\n\nrows = [json.loads(line) "}
        <V>for</V>
        {" line "}
        <V>in</V>
        {" open("}
        <K>swipestats.jsonl</K>
        {")]\npeople = [r "}
        <V>for</V>
        {" r "}
        <V>in</V>
        {" rows "}
        <V>if</V>
        {" r["}
        <K>type</K>
        {"] == "}
        <K>profile</K>
        {"]\n\n"}
        <C>{"# one person, everything, straight into the prompt"}</C>
        {"\nprompt = json.dumps(people[0])"}
      </pre>
    </div>
  );
}

function FinalCta() {
  return (
    <CtaSplit
      label="AI license"
      title="Tell us what you're training."
      lead="Send the model and the use. We reply with terms, a price and a delivery date."
      actions={
        <>
          <a
            href={CONTACT_HREF}
            className={marketingButton({ variant: "primary", size: "lg" })}
          >
            Get an AI license
          </a>
          <Link
            href={SAMPLE_DOWNLOAD}
            target="_blank"
            className={marketingButton({ variant: "ink", size: "lg" })}
          >
            <Download className="size-4" aria-hidden />
            Download the sample
          </Link>
        </>
      }
      visual={<LoadSnippet />}
    />
  );
}

export default function AITrainingDataPage() {
  return (
    <>
      <Hero />
      <Stats />
      <UseCases />
      <Record />
      <Governance />
      <Process />
      <DataPaths current="ai" />
      <Faq />
      <FinalCta />
    </>
  );
}
