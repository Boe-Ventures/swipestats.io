import type { LucideIcon } from "lucide-react";
import {
  ArrowUpRight,
  BookOpen,
  ChartColumn,
  FileText,
  GraduationCap,
  Newspaper,
  Play,
} from "lucide-react";

type Work = {
  kind: string;
  icon: LucideIcon;
  date?: string;
  title: string;
  body: string;
  author: string;
  affiliation: string;
  href: string;
  /** Overrides the initials in the author badge. */
  mark?: string;
};

/**
 * Public work built on SwipeStats data. Every entry links to the source;
 * the summaries are ours, so keep them to what each source shows.
 */
const works: Work[] = [
  {
    kind: "Preprint · arXiv",
    icon: FileText,
    date: "Dec 2026",
    title: "ScamBridge: scam detection through psychological techniques",
    body: "Used 500 real SwipeStats dating messages as the genuine conversations a romance-scam detector has to tell apart from scams.",
    author: "Wang, Zhang, Yang, Lee and Yang",
    affiliation: "Penn State and University of Pennsylvania",
    href: "https://arxiv.org/html/2612.26774",
  },
  {
    kind: "Journal paper · APA PsycNet",
    icon: BookOpen,
    date: "2025",
    title: "Shortcuts to insincerity",
    body: "Peer-reviewed psychology research on modern dating, indexed by the American Psychological Association.",
    author: "Peer-reviewed paper",
    affiliation: "APA PsycNet",
    mark: "APA",
    href: "https://psycnet.apa.org/record/2025-41529-001",
  },
  {
    kind: "Study · TrustYourMatch",
    icon: ChartColumn,
    date: "2026",
    title: "We analyzed 1,000 real Tinder profiles",
    body: "Men who liked fewer than 10% of profiles matched at 10.2%, against 3.3% for men who liked 40% or more.",
    author: "Ammar Čeliković",
    affiliation: "Founder, TrustYourMatch",
    href: "https://trustyourmatch.com/tinder-study-swiping-strategy/",
  },
  {
    kind: "Article · The Bold Italic",
    icon: Newspaper,
    date: "Mar 2021",
    title: "Why do women have the upper hand on Tinder?",
    body: "Women swipe far more selectively, yet average about 2.75 matches a day against roughly 1.1 for men.",
    author: "Brayden Gerrard",
    affiliation: "With the SwipeStats founder",
    href: "https://thebolditalic.com/the-two-worlds-of-tinder-f1c34e800db4",
  },
  {
    kind: "University project · URV and UPC",
    icon: GraduationCap,
    title: "Tinder big data analysis",
    body: "A 560 MB export analysed with Python and MongoDB: men give about 3.1 times more likes, women get about twice the matches.",
    author: "Mario Lozano Cortés",
    affiliation: "Universitat Rovira i Virgili and UPC Barcelona",
    href: "https://github.com/SrLozano/Tinder-Big-Data-Analysis",
  },
  {
    kind: "Article · Towards Data Science",
    icon: Newspaper,
    title: "I analyzed hundreds of users' Tinder data",
    body: "A data story across hundreds of real accounts, messages included.",
    author: "Towards Data Science",
    affiliation: "Medium",
    mark: "TDS",
    href: "https://medium.com/data-science/i-analyzed-hundreds-of-users-tinder-data-including-messages-so-you-dont-have-to-14c6dc4a5fdd",
  },
  {
    kind: "Video · YouTube",
    icon: Play,
    title: "Are dating apps really stacked against men?",
    body: "Two creator videos built on the dataset, with more than a million views between them.",
    author: "Also: Are dating apps pay-to-win?",
    affiliation: "YouTube",
    mark: "YT",
    href: "https://www.youtube.com/watch?v=3pvkgUc9Zbc",
  },
];

function initials(name: string) {
  return name
    .split(/[\s,]+/)
    .filter((part) => /^[A-ZÀ-Ž]/.test(part))
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
}

function WorkCard({ work }: { work: Work }) {
  const Icon = work.icon;
  return (
    <a
      href={work.href}
      target="_blank"
      rel="noopener noreferrer"
      className="group border-border bg-background hover:border-foreground/30 mb-4 flex break-inside-avoid flex-col gap-4 rounded-[20px] border p-6 transition-colors"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="ss-label flex items-center gap-2">
          <Icon className="size-3.5" aria-hidden />
          {work.kind}
        </span>
        {work.date && (
          <span className="ss-mono text-muted-foreground text-[12px]">
            {work.date}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="ss-heading text-[17px] leading-6">{work.title}</h3>
        <p className="ss-body text-[14px] leading-[22px]">{work.body}</p>
      </div>
      <div className="flex items-center gap-3">
        <span
          className="bg-muted text-muted-foreground flex size-8 flex-none items-center justify-center rounded-full text-[12px] font-semibold"
          aria-hidden
        >
          {work.mark ?? initials(work.author)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[14px] font-semibold">
            {work.author}
          </span>
          <span className="text-muted-foreground truncate text-[13px]">
            {work.affiliation}
          </span>
        </span>
        <ArrowUpRight
          className="text-muted-foreground group-hover:text-primary size-4 flex-none transition-colors"
          aria-hidden
        />
      </div>
    </a>
  );
}

export function PublishedWork() {
  return (
    <section className="py-28 max-[720px]:py-16">
      <div className="ss-wrap flex flex-col gap-12">
        <div className="flex flex-wrap items-end justify-between gap-x-16 gap-y-6">
          <div className="flex max-w-[640px] flex-col gap-5">
            <p className="ss-label ss-label-rose">Published with SwipeStats</p>
            <h2 className="ss-title">Built on the data.</h2>
          </div>
          <p className="ss-body max-w-[420px]">
            Papers, articles, studies and videos that used SwipeStats data.
            Every card links to the original.
          </p>
        </div>
        <div className="columns-1 gap-4 md:columns-2 lg:columns-3">
          {works.map((work) => (
            <WorkCard key={work.href} work={work} />
          ))}
        </div>
      </div>
    </section>
  );
}
