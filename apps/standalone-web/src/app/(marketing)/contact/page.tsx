import type { Metadata } from "next";
import Link from "next/link";

import ContactBooking from "./ContactBooking";

export const metadata: Metadata = {
  title: "Contact Us",
  description:
    "Schedule a call with our team to learn how SwipeStats can help you understand your dating data better.",
  alternates: {
    canonical: "/contact",
  },
  openGraph: {
    title: "Contact Us | SwipeStats",
    description:
      "Schedule a call with our team to learn how SwipeStats can help you understand your dating data better.",
    url: "/contact",
  },
};

const routes = [
  {
    title: "Research and datasets",
    body: "Academic and commercial licensing",
    href: "/research",
  },
  {
    title: "AI training data",
    body: "Governed, consented behavioral data",
    href: "/ai-training-data",
  },
  {
    title: "List a dating service",
    body: "Coaches, photographers, matchmakers, apps",
    href: "/dating-services#list-with-us",
  },
];

export default function ContactPage() {
  return (
    <section className="pt-[72px] pb-28 max-[720px]:pt-12 max-[720px]:pb-16">
      <div className="ss-wrap flex flex-wrap items-start gap-x-20 gap-y-14">
        <div className="flex max-w-[480px] min-w-0 flex-[1_1_360px] flex-col gap-7">
          <p className="ss-label ss-label-rose">Contact</p>
          <h1 className="ss-display text-[clamp(48px,6vw,88px)]">
            Talk to the team.
          </h1>
          <p className="ss-lede">
            Schedule a call to learn how SwipeStats can help you understand
            dating data: for research, licensing, press or partnerships.
          </p>

          <nav aria-label="Common reasons to get in touch">
            <ul className="border-border m-0 flex list-none flex-col border-t p-0">
              {routes.map((route) => (
                <li key={route.href} className="border-border border-b">
                  <Link
                    href={route.href}
                    className="group flex items-center justify-between gap-4 py-[18px]"
                  >
                    <span className="flex flex-col">
                      <span className="group-hover:text-primary font-semibold transition-colors">
                        {route.title}
                      </span>
                      <span className="ss-body text-sm">{route.body}</span>
                    </span>
                    <span
                      aria-hidden
                      className="text-primary transition-transform group-hover:translate-x-0.5"
                    >
                      →
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <dl className="m-0 flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <dt className="ss-label">Email</dt>
              <dd className="m-0">
                <a href="mailto:kris@swipestats.io" className="ss-link">
                  kris@swipestats.io
                </a>
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="ss-label">Response time</dt>
              <dd className="ss-body m-0 text-sm">
                We typically respond within 24 hours on business days. For
                academic research or data requests, mention it in your booking.
              </dd>
            </div>
          </dl>

          <p className="ss-body text-sm">
            Questions about your own data? Most answers are in the{" "}
            <Link href="/#faq" className="ss-link">
              FAQ
            </Link>{" "}
            and the{" "}
            <Link href="/privacy" className="ss-link">
              privacy policy
            </Link>
            .
          </p>
        </div>

        <div className="w-full min-w-0 flex-[2_1_560px]">
          <ContactBooking />
        </div>
      </div>
    </section>
  );
}
