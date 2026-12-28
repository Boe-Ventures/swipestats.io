import Link from "next/link";
import { withInternalUtm } from "@/lib/cta-links";
import { marketingButton } from "@/app/(marketing)/_components/marketing-ui";

interface Feature {
  label: string;
  description?: string;
}

interface CtaCardProps {
  eyebrow?: string;
  title?: string;
  description?: string;
  buttonText?: string;
  buttonHref?: string;
  /** Kept for old posts; not shown. */
  features?: Feature[];
}

const AVERAGES = [
  { label: "Match rate", avg: "5.3%" },
  { label: "Like rate", avg: "46%" },
  { label: "Swipes a day", avg: "54" },
];

/** The benchmark card: averages from our data, with an empty "you" column. */
export function CtaCard({
  eyebrow = "Your numbers",
  title = "How does your match rate compare?",
  description = "Upload your Tinder or Hinge export and see your own numbers next to these averages in about a minute.",
  buttonText = "See my numbers",
  buttonHref = "/upload",
}: CtaCardProps) {
  return (
    <aside className="ss-ink grid items-center gap-8 rounded-3xl p-6 sm:grid-cols-[minmax(0,1fr)_236px] sm:p-8">
      <div className="flex flex-col gap-3.5">
        <p className="ss-label text-primary!">{eyebrow}</p>
        <p className="text-ink-foreground text-[26px] leading-[1.1] font-[750] tracking-[-0.03em] text-balance sm:text-[28px]">
          {title}
        </p>
        <p className="text-ink-muted-foreground text-[15px] leading-[1.55]">
          {description}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 pt-1.5">
          <Link
            href={withInternalUtm(buttonHref, {
              medium: "blog_cta_card",
              campaign: "blog_conversion",
              content: buttonText,
            })}
            className={marketingButton({ variant: "primary", size: "lg" })}
          >
            {buttonText}
          </Link>
          <span className="ss-mono text-ink-muted-foreground text-xs tracking-[0.04em]">
            Free · no account
          </span>
        </div>
      </div>
      <div aria-hidden className="hidden sm:block">
        <div className="grid grid-cols-[minmax(0,1fr)_64px_64px] items-center gap-2 pb-3 text-sm">
          <span />
          <span className="ss-mono text-ink-muted-foreground text-center text-xs">
            AVG
          </span>
          <span className="ss-mono text-primary text-center text-xs">YOU</span>
        </div>
        {AVERAGES.map((row) => (
          <div
            key={row.label}
            className="border-ink-border grid grid-cols-[minmax(0,1fr)_64px_64px] items-center gap-2 border-t py-3 text-sm"
          >
            <span className="text-ink-muted-foreground">{row.label}</span>
            <span className="ss-mono text-ink-foreground text-center">
              {row.avg}
            </span>
            <span className="ss-mono inline-grid h-[26px] min-w-10 place-items-center justify-self-center rounded-full border border-dashed border-rose-400/70 px-2 text-xs font-semibold text-rose-300">
              ?
            </span>
          </div>
        ))}
      </div>
    </aside>
  );
}
