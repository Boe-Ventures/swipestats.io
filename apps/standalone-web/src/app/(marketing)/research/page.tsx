import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, Download, Minus } from "lucide-react";
import { cn } from "@/components/ui/lib/utils";
import { GridBg, marketingButton } from "../_components/marketing-ui";
import { FaqList } from "../_components/FaqList";
import { InsightsShowcase } from "../InsightsShowcase";
import { ResearchPricingSection } from "./ResearchPricingSection";
import { marketingOgImage } from "@/lib/og-images";
import { withInternalUtm } from "@/lib/cta-links";

/** Profile count shown across the page. Matches the home page and banner. */
const PROFILES = "12,000+";

const researchOgImage = marketingOgImage({
  title: "Dating data that’s almost impossible to get",
  subtitle: `Anonymized, consent-based behavior from ${PROFILES} real dating-app users.`,
  path: "/research",
  screenshot: "/images/og/screenshots/research.jpg",
});

const description = `Anonymized, consent-based behavior from ${PROFILES} real dating-app users: swipes, matches, and message statistics. Ready to analyze, publish, and cite.`;

export const metadata: Metadata = {
  title: "Research Datasets",
  description,
  alternates: {
    canonical: "/research",
  },
  openGraph: {
    title: "Research Datasets | SwipeStats",
    description,
    url: "/research",
    images: [
      {
        url: researchOgImage,
        width: 1200,
        height: 630,
        alt: "SwipeStats anonymized research dataset",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Dating Data That’s Almost Impossible to Get",
    description: `Anonymized, consent-based behavior from ${PROFILES} real dating-app users.`,
    images: [researchOgImage],
  },
};

const SAMPLE_DOWNLOAD = "/downloads/swipestats-demo-dataset.jsonl.zip";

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

function HeroDataCard() {
  return (
    <div className="ss-ink min-w-0 flex-[1_1_440px] overflow-hidden rounded-[20px]">
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-(--ink-border) px-5 py-3.5">
        <span className="ss-mono text-[12px] text-(--ink-muted-foreground)">
          research-2026-02-23.jsonl
        </span>
        <span className="ss-mono text-[12px] text-(--ink-muted-foreground)">
          line 1 of {PROFILES}
        </span>
      </div>
      <pre className="ss-mono m-0 overflow-x-auto px-6 py-5 text-[13px] leading-[1.75] [tab-size:2]">
        {"{\n  "}
        <K>profile</K>
        {": {\n    "}
        <K>gender</K>: <V>&quot;MALE&quot;</V>, <K>ageAtUpload</K>: <V>27</V>
        {",\n    "}
        <K>country</K>: <V>&quot;NO&quot;</V>
        {", …\n  },\n  "}
        <K>meta</K>
        {": {\n    "}
        <K>swipeLikesTotal</K>: <V>8432</V>
        {",\n    "}
        <K>matchesTotal</K>: <V>386</V>
        {",\n    "}
        <K>matchRate</K>: <V>0.046</V>
        {",\n    "}
        <K>messagesSentTotal</K>: <V>2914</V>
        {", …\n  },\n  "}
        <K>usage</K>
        {": [\n    { "}
        <K>dateStamp</K>: <V>&quot;2025-07-12&quot;</V>, <K>swipeLikes</K>:{" "}
        <V>38</V>
        {", … },\n    "}
        <C>{"/* +411 daily records */"}</C>
        {"\n  ],\n  "}
        <K>matchCount</K>: <V>386</V>
        {"\n}"}
      </pre>
    </div>
  );
}

function Hero() {
  return (
    <section className="relative overflow-x-clip pt-[72px] pb-16 max-[720px]:pt-12">
      <GridBg />
      <div className="ss-wrap flex flex-wrap items-center gap-14">
        <div className="flex max-w-[640px] min-w-0 flex-[1_1_480px] flex-col gap-7">
          <p className="ss-label ss-label-rose">
            Research datasets · University of Chicago · APA
          </p>
          <h1 className="ss-display text-[clamp(44px,5.8vw,84px)]">
            The dating data that&apos;s almost impossible to get.
          </h1>
          <p className="ss-lede">
            Anonymized, consent-based behavior from{" "}
            <strong className="text-foreground font-semibold">
              {PROFILES} real dating-app users
            </strong>
            : swipes, matches, and message statistics. Ready to analyze,
            publish, and cite. Not a survey.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="#pricing"
              className={marketingButton({ variant: "primary", size: "lg" })}
            >
              Browse datasets
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link
              href={SAMPLE_DOWNLOAD}
              target="_blank"
              className={marketingButton({ variant: "ghost", size: "lg" })}
            >
              <Download className="h-4 w-4" aria-hidden />
              Download free sample
            </Link>
          </div>
        </div>
        <HeroDataCard />
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- stats */

const stats = [
  { label: "Profiles", value: PROFILES },
  { label: "Swipes", value: "294M" },
  { label: "Messages", value: "1.1M" },
  { label: "YouTube views from our data", value: "1.2M+", accent: true },
];

function Stats() {
  return (
    <section className="pb-24 max-[720px]:pb-16">
      <div className="ss-wrap">
        <div className="ss-cells grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="flex flex-col gap-3 p-7 max-sm:p-6">
              <p className="ss-label">{s.label}</p>
              <p
                className={cn(
                  "ss-num m-0 text-[44px] sm:text-[52px]",
                  s.accent && "text-primary",
                )}
              >
                {s.value}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- why */

const valueProps = [
  {
    title: "Observed, not claimed",
    body: "Daily swipe, match, and message counts from users’ Tinder exports, ready for longitudinal analysis.",
  },
  {
    title: "Anonymized and consent-based",
    body: "Profiles are voluntarily uploaded by their owners. Purchased exports omit account links, original bios, photos, and raw conversation text.",
  },
  {
    title: "Rich, computed data model",
    body: "Profile fields, computed statistics, daily usage records, and match counts in one JSONL record per profile.",
  },
  {
    title: "Continuously refreshed",
    body: "New profiles arrive every week as users upload their exports. Fresh tiers ship the most recent activity available.",
  },
];

function Why() {
  return (
    <section className="border-border border-t py-24 max-[720px]:py-16">
      <div className="ss-wrap flex flex-col gap-12">
        <div className="flex flex-wrap items-end justify-between gap-x-16 gap-y-6">
          <div className="flex max-w-[720px] flex-col gap-5">
            <p className="ss-label ss-label-rose">Why it&apos;s different</p>
            <h2 className="ss-title">Real behavior, not self-reports.</h2>
          </div>
          <p className="ss-body max-w-[440px]">
            Dating apps don&apos;t share user data, and surveys can&apos;t
            capture what people actually do. SwipeStats is built from users’ own
            GDPR exports: the ground truth of how people swipe, match, and talk.
          </p>
        </div>
        <div className="ss-cells grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {valueProps.map((p) => (
            <div key={p.title} className="flex flex-col gap-3 p-8 max-sm:p-6">
              <h3 className="ss-heading text-[19px] leading-7">{p.title}</h3>
              <p className="ss-body">{p.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- schema */

const schemaKeys = [
  {
    name: "profile",
    count: "28 fields",
    body: "Demographics, bio, interests, education, search filters.",
  },
  {
    name: "meta",
    count: "24 metrics",
    body: "Pre-computed match rate, response time, ghosting and more.",
  },
  {
    name: "usage[]",
    count: "15 / day",
    body: "One record per active day: swipes, matches, messages. 2.4M daily records across the dataset.",
  },
  {
    name: "matchCount",
    count: "Total",
    body: "Number of retained match records for the profile.",
  },
];

function Schema() {
  return (
    <section id="schema" className="scroll-mt-20 pb-24 max-[720px]:pb-16">
      <div className="ss-wrap flex flex-wrap gap-x-24 gap-y-12">
        <div className="flex max-w-[420px] min-w-0 flex-[1_1_320px] flex-col gap-5">
          <p className="ss-label ss-label-rose">Data model</p>
          <h2 className="ss-title">What each profile record contains.</h2>
          <p className="ss-body">
            Gzip-compressed JSONL, one line per profile, with metadata and
            citation records alongside. 70+ documented variables, ready for
            Python, R and pandas.
          </p>
          <p className="ss-body">
            Raw conversations and photos are excluded from purchased downloads.
            Custom conversation datasets require a separate agreement.
          </p>
          <Link href={SAMPLE_DOWNLOAD} target="_blank" className="ss-link">
            Download the free sample →
          </Link>
        </div>
        <dl className="m-0 flex min-w-0 flex-[2_1_520px] flex-col">
          {schemaKeys.map((k) => (
            <div
              key={k.name}
              className="border-border flex flex-wrap items-baseline gap-x-6 gap-y-2 border-t py-[22px] last:border-b"
            >
              <dt className="ss-mono w-[140px] text-[15px] font-medium">
                {k.name}
              </dt>
              <dd className="ss-mono text-primary m-0 w-[110px] text-[13px]">
                {k.count}
              </dd>
              <dd className="ss-body m-0 min-w-0 flex-[1_1_240px]">{k.body}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- live demo */

function Demo() {
  return (
    <section className="border-border border-t py-24 max-[720px]:py-16">
      <div className="ss-wrap flex flex-col gap-12">
        <div className="flex flex-wrap items-end justify-between gap-x-16 gap-y-6">
          <div className="flex max-w-[720px] flex-col gap-5">
            <p className="ss-label ss-label-rose">See it before you buy</p>
            <h2 className="ss-title">A glimpse of what&apos;s inside.</h2>
          </div>
          <p className="ss-body max-w-[440px]">
            Explore analytics for an example profile. Purchased datasets contain
            the fields listed above; this interface shows analyses you can build
            from dating-app exports.
          </p>
        </div>
        {/* the real, data-driven insights (same charts that ship) */}
        <div className="min-w-0">
          <InsightsShowcase />
        </div>
        <Link
          href={SAMPLE_DOWNLOAD}
          target="_blank"
          className="ss-link self-start"
        >
          Download the free sample profile →
        </Link>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- use cases */

const useCases = [
  {
    role: "Creators",
    title: "Content that actually resonates",
    body: "One creator turned our dataset into two videos on dating-app trends. Nearly 1.5M combined views. The data is the hook.",
    links: [
      {
        href: "https://www.youtube.com/watch?v=02Ss76rFInw",
        label: "“The Truth About Dating Apps”",
      },
      {
        href: "https://www.youtube.com/watch?v=3pvkgUc9Zbc",
        label: "“Dating App Data Analysis”",
      },
    ],
  },
  {
    role: "Researchers",
    title: "Publish credible, real-world research",
    body: "The University of Chicago and others have used SwipeStats for studies on modern dating. Thousands of profiles, statistical power.",
    links: [
      {
        href: "https://psycnet.apa.org/record/2025-41529-001",
        label: "APA: “Shortcuts to insincerity”",
      },
    ],
  },
  {
    role: "Journalists",
    title: "Data-driven stories that get read",
    body: "Writers have analyzed hundreds of profiles, including messages, to surface patterns no survey could reveal.",
    links: [
      {
        href: "https://medium.com/data-science/i-analyzed-hundreds-of-users-tinder-data-including-messages-so-you-dont-have-to-14c6dc4a5fdd",
        label: "“I analyzed hundreds of users’ Tinder data”",
      },
    ],
  },
  {
    role: "Data scientists",
    title: "Build a portfolio on unique data",
    body: "Practice analysis and visualization on a domain everyone relates to, with a real, rich dataset.",
    links: [{ href: SAMPLE_DOWNLOAD, label: "See the data structure" }],
  },
];

function UseCases() {
  return (
    <section className="ss-ink dark py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-col gap-12">
        <div className="flex max-w-[760px] flex-col gap-5">
          <p className="ss-label ss-label-rose">Who uses it</p>
          <h2 className="ss-title">
            From viral videos to peer-reviewed research.
          </h2>
        </div>
        <div className="ss-cells grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {useCases.map((c) => (
            <article
              key={c.role}
              className="flex flex-col gap-3 p-8 max-sm:p-6"
            >
              <p className="ss-label">{c.role}</p>
              <h3 className="ss-heading text-[19px] leading-7">{c.title}</h3>
              <p className="ss-body flex-1">{c.body}</p>
              <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
                {c.links.map((l) => (
                  <li key={l.href + l.label}>
                    <a
                      href={l.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ss-link text-[14px]"
                    >
                      {l.label} →
                    </a>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          <Link
            href={withInternalUtm("/ai-training-data", {
              medium: "research_use_cases",
              campaign: "ai_training_data",
              content: "explore",
            })}
            className="ss-link"
          >
            Training a model? See AI training data →
          </Link>
          <a
            href="mailto:kris@swipestats.io?subject=AI%20training%20data%20inquiry"
            className="ss-link"
          >
            Discuss a custom dataset →
          </a>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- comparison */

const planCols = [
  "Free sample",
  "Starter",
  "Standard",
  "Fresh",
  "Premium",
  "Academic",
];
const POPULAR_COL = 3;

const planRows: { label: string; cells: (string | boolean)[] }[] = [
  {
    label: "Price",
    cells: ["$0", "$15", "$50–$600", "$150", "$300", "$1,500+"],
  },
  {
    label: "Profiles",
    cells: ["1", "10", "1,000–12,000", "1,000", "3,000", "5,000+"],
  },
  {
    label: "Price / profile",
    cells: ["$0", "$1.50", "$0.05", "$0.15", "$0.10", "$0.30"],
  },
  {
    label: "Data recency",
    cells: ["Sample", "Mixed", "Mixed", "Newest", "Newest", "By request"],
  },
  {
    label: "Support",
    cells: [false, "Email", "Email", "Priority", "Priority", "Priority"],
  },
  {
    label: "Commercial use",
    cells: [false, false, true, true, true, true],
  },
  {
    label: "Publication rights",
    cells: [false, false, true, true, true, true],
  },
  {
    label: "Student distribution",
    cells: [false, false, false, false, false, true],
  },
];

function PlanCell({ value }: { value: string | boolean }) {
  if (value === true)
    return (
      <>
        <Check className="text-primary mx-auto size-4" aria-hidden />
        <span className="sr-only">Included</span>
      </>
    );
  if (value === false)
    return (
      <>
        <Minus
          className="text-muted-foreground/60 mx-auto size-4"
          aria-hidden
        />
        <span className="sr-only">Not included</span>
      </>
    );
  return (
    <span className={cn(value === "Priority" && "text-primary font-semibold")}>
      {value}
    </span>
  );
}

function Comparison() {
  return (
    <section className="pb-28 max-[720px]:pb-16">
      <div className="ss-wrap flex flex-col gap-6">
        <h3 className="ss-heading">Every plan, side by side</h3>
        <div
          className="border-border relative overflow-x-auto rounded-2xl border"
          role="region"
          aria-label="Plan comparison"
          tabIndex={0}
        >
          <table className="w-full min-w-[760px] border-collapse text-[14px]">
            <thead>
              <tr>
                <th className="bg-muted border-border sticky left-0 z-[1] border-b px-[18px] py-3.5 text-left">
                  <span className="sr-only">Feature</span>
                </th>
                {planCols.map((c, i) => (
                  <th
                    key={c}
                    scope="col"
                    className={cn(
                      "bg-muted border-border border-b px-[18px] py-3.5 text-center text-[13px] font-semibold whitespace-nowrap",
                      i === POPULAR_COL && "text-primary",
                    )}
                  >
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {planRows.map((r) => (
                <tr key={r.label} className="group">
                  <th
                    scope="row"
                    className="bg-background group-hover:bg-muted border-border sticky left-0 z-[1] border-b px-[18px] py-3.5 text-left font-semibold whitespace-nowrap group-last:border-b-0"
                  >
                    {r.label}
                  </th>
                  {r.cells.map((c, i) => (
                    <td
                      key={i}
                      className="ss-mono group-hover:bg-muted text-muted-foreground border-border border-b px-[18px] py-3.5 text-center text-[13px] whitespace-nowrap group-last:border-b-0"
                    >
                      <PlanCell value={c} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- faq */

const faqs = [
  {
    q: "Where does the data come from?",
    a: "Users voluntarily upload their Tinder exports. Purchased research downloads include profile fields, calculated statistics, daily usage, and match counts. Account links, original bios, photos, and raw conversation text are excluded. Check the license terms for your intended use.",
  },
  {
    q: "What format is the data in?",
    a: "Purchased datasets use JSONL: one JSON object per line, one line per profile. You can load it into Python or R. Academic packages can use a dated, read-only Postgres snapshot, with the included tables and fields agreed before delivery.",
  },
  {
    q: "Can I get a larger dataset or message-level data?",
    a: "Contact us about an academic research package. We will confirm the available profile count and the fields you need, including whether message-level data is part of your package. Database access is prepared individually, and we agree on delivery timing with you.",
  },
  {
    q: "Can I use this for commercial projects?",
    a: "Yes. The Standard tier and above include full commercial-use rights. Blog posts, YouTube videos, paid research, or any commercial purpose are covered. Check your tier for specifics.",
  },
  {
    q: "Can I publish research using this data?",
    a: "Absolutely. Standard tier and above include publication rights; we just ask that you cite SwipeStats as your data source. Researchers and journalists already have. See the documentation for the recommended citation format.",
  },
  {
    q: "How recent is the data?",
    a: "Starter and Standard mix timeframes. Fresh and Premium ship the most recent profiles available. Academic packages can request specific periods. A delivered snapshot stays fixed for reproducible analysis; later refreshes are arranged separately. New profiles continue to arrive in SwipeStats.",
  },
  {
    q: "How do I cite this in research?",
    a: 'We provide a standard citation with every download. Generally: "SwipeStats.io Dating App Dataset, [Year], [Number of Profiles]". The documentation page has APA and BibTeX formats ready to copy.',
  },
];

function Faq() {
  return (
    <section
      id="faq"
      className="border-border scroll-mt-20 border-t pt-24 pb-28 max-[720px]:py-16"
    >
      <div className="ss-wrap flex flex-wrap gap-x-24 gap-y-12">
        <div className="flex max-w-[380px] min-w-0 flex-[1_1_300px] flex-col gap-5">
          <p className="ss-label ss-label-rose">FAQ</p>
          <h2 className="ss-title">Questions, answered.</h2>
          <p className="ss-body">
            Something else?{" "}
            <a href="mailto:kris@swipestats.io" className="ss-link">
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

export default function ResearchPage() {
  return (
    <>
      <Hero />
      <Stats />
      <Why />
      <Schema />
      <Demo />
      <UseCases />
      <ResearchPricingSection />
      <Comparison />
      <Faq />
    </>
  );
}
