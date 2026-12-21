import Link from "next/link";

import { CookiePreferencesLink } from "@/components/analytics/CookieBanner";
import { SwipeStatsMark } from "@/components/ui/SwipeStatsMark";

import { ExportNewsletter } from "./_components/NewsletterSignup";

const COLUMNS = [
  {
    label: "Product",
    links: [
      { name: "Upload your data", href: "/upload" },
      { name: "How to request your data", href: "/how-to-request-your-data" },
      { name: "Profile Compare", href: "/profile-compare" },
      { name: "SwipeRank", href: "/leaderboard" },
      { name: "Profile directory", href: "/directory" },
    ],
  },
  {
    label: "Research",
    links: [
      { name: "Datasets", href: "/research" },
      { name: "Pricing", href: "/research#pricing" },
      { name: "AI training data", href: "/ai-training-data" },
      { name: "Download a dataset", href: "/research/download" },
    ],
  },
  {
    label: "Resources",
    links: [
      { name: "Blog", href: "/blog" },
      { name: "Dating services", href: "/dating-services" },
      { name: "FAQ", href: "/#faq" },
      { name: "Contact", href: "/contact" },
    ],
  },
  {
    label: "Legal",
    links: [
      { name: "Privacy policy", href: "/privacy" },
      { name: "Terms of service", href: "/tos" },
      { name: "Cookie settings", href: "/cookies" },
    ],
  },
];

const SOCIAL = [
  { name: "Instagram", href: "https://instagram.com/swipestats_io" },
  { name: "X", href: "https://x.com/swipestats_io" },
  { name: "GitHub", href: "https://github.com/Boe-Ventures/swipestats.io" },
];

const linkClass =
  "text-ink-muted-foreground hover:text-ink-foreground text-sm transition-colors";

export default function Footer() {
  return (
    // On tall desktop screens the page scrolls up off the footer, which
    // waits underneath (`.ss-footer-reveal`, with `main` above it).
    <footer className="ss-ink ss-footer-reveal isolate overflow-hidden pt-20 max-[720px]:pt-14">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-[320px] -right-[200px] -z-10 size-[680px] rounded-full opacity-70 blur-[10px] [background:radial-gradient(circle,color-mix(in_oklch,var(--brand-500)_36%,transparent),transparent_65%)] max-[720px]:size-[420px] max-[720px]:opacity-50"
      />
      <div className="ss-wrap flex flex-col gap-14">
        <div className="flex flex-wrap justify-between gap-12">
          <div className="flex max-w-[360px] flex-[1_1_280px] flex-col gap-4">
            <Link href="/" className="flex items-center gap-2.5">
              <SwipeStatsMark tile className="size-[30px]" />
              <span className="text-[19px] font-extrabold tracking-[-0.03em]">
                SwipeStats
              </span>
            </Link>
            <p className="ss-body">
              Your Tinder, Hinge and Raya exports, turned into charts. Free,
              anonymous and open source.
            </p>
            <ExportNewsletter />
          </div>
          <nav
            aria-label="Footer"
            className="grid flex-[3_1_560px] grid-cols-2 gap-8 sm:grid-cols-4"
          >
            {COLUMNS.map((column) => (
              <div key={column.label} className="flex flex-col gap-3">
                <p className="ss-label">{column.label}</p>
                {column.links.map((link) =>
                  link.href === "/cookies" ? (
                    <CookiePreferencesLink
                      key={link.name}
                      className={linkClass}
                    >
                      {link.name}
                    </CookiePreferencesLink>
                  ) : (
                    <Link
                      key={link.name}
                      href={link.href}
                      className={linkClass}
                    >
                      {link.name}
                    </Link>
                  ),
                )}
              </div>
            ))}
          </nav>
        </div>
        <hr className="ss-rule" />
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
          <p className="ss-mono text-ink-muted-foreground m-0 text-[13px]">
            © 2026 Boe Ventures AS · Made with 🔥 in Norway by{" "}
            <Link
              href="https://instagram.com/kristianeboe"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-ink-foreground"
            >
              @kristianeboe
            </Link>
          </p>
          <div className="flex flex-wrap gap-6">
            {SOCIAL.map((item) => (
              <a
                key={item.name}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                {item.name}
              </a>
            ))}
          </div>
        </div>
        <p
          aria-hidden
          className="m-0 -mt-2 pb-12 text-center text-[clamp(64px,16.6vw,226px)] leading-[0.9] font-extrabold tracking-[-0.055em] whitespace-nowrap select-none max-[720px]:pb-8"
        >
          {/* px widens the painted box so the tight tracking keeps the last
              glyph inside it (bg-clip-text) */}
          <span className="from-ink-foreground/90 via-ink-foreground/45 to-ink-foreground/15 bg-linear-to-b bg-clip-text px-[0.08em] text-transparent">
            SwipeStats
          </span>
        </p>
      </div>
    </footer>
  );
}
