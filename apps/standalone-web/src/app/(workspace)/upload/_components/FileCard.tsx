"use client";

import { ChevronRight, ExternalLink } from "lucide-react";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/ui/button";

import { useAddedApps, type UploadApp } from "./apps";

interface HowTo {
  steps: { title: string; detail?: string; path?: string[] }[];
  /** Opens the place the first step happens. */
  link?: { href: string; label: string };
  note?: ReactNode;
}

/**
 * What the extractors in lib/upload take out in the browser, and what they
 * send. Keep these in step with that code.
 */
const PRIVACY: Partial<Record<UploadApp, { removed: string; sent: string }>> = {
  tinder: {
    removed: "Name, email, phone number and exact location",
    sent: "Activity, profile, messages, and photos if you share them",
  },
  hinge: {
    removed: "Name, email, phone number, IP addresses and exact location",
    sent: "Activity, profile, messages, and photos if you share them",
  },
  raya: {
    removed: "Name, email, contacts, exact location and message text",
    sent: "Daily activity counts, profile, and photos if you share them",
  },
};

function PrivacyFacts({ app }: { app: UploadApp }) {
  const facts = PRIVACY[app];
  if (!facts) return null;
  return (
    <dl className="flex flex-col gap-2 text-[13px] leading-[18px]">
      {[
        ["Removed in your browser", facts.removed],
        ["Uploaded", facts.sent],
      ].map(([label, value]) => (
        <div key={label}>
          <dt className="text-foreground font-semibold">{label}</dt>
          <dd className="text-muted-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const EMAIL_STEPS = [
  { title: "Wait for the email", detail: "24 to 48 hours" },
  { title: "Download the zip", detail: "From the link in the email" },
];

const HOW_TO: Record<UploadApp, HowTo> = {
  tinder: {
    steps: [
      { title: "Request your data", detail: "On Tinder's website, signed in" },
      ...EMAIL_STEPS,
    ],
    link: { href: "https://account.gotinder.com/data", label: "Open Tinder" },
    note: (
      <a
        href="https://www.help.tinder.com/hc/en-us/requests/new"
        target="_blank"
        rel="noopener noreferrer"
        className="hover:text-foreground underline underline-offset-2"
      >
        Deleted your account?
      </a>
    ),
  },
  hinge: {
    steps: [
      {
        title: "Request your data",
        path: ["Your photo", "Account Settings", "Download My Data"],
      },
      ...EMAIL_STEPS,
    ],
    note: (
      <a
        href="https://help.hinge.co/hc/en-us"
        target="_blank"
        rel="noopener noreferrer"
        className="hover:text-foreground underline underline-offset-2"
      >
        Deleted your account?
      </a>
    ),
  },
  raya: {
    steps: [
      { title: "Request your data", detail: "By email to Raya support" },
      { title: "Wait for the reply", detail: "Raya support sends a zip" },
      { title: "Download the zip", detail: "From the reply" },
    ],
    link: {
      href: "mailto:members@rayatheapp.com?subject=Personal%20data%20request",
      label: "Email Raya",
    },
  },
  bumble: {
    steps: [
      {
        title: "Request your data",
        detail: 'Write "Request my data" in the contact form',
      },
      { title: "Wait for the email", detail: "Up to 30 days" },
    ],
    link: {
      href: "https://support.bumble.com/hc/en-us/requests/new",
      label: "Contact Bumble",
    },
    note: "Deleted your profile more than 28 days ago? Bumble may no longer have it.",
  },
};

const heading =
  "text-foreground text-xl leading-7 font-bold tracking-[-0.02em]";

function HowToGetIt({ app }: { app: UploadApp }) {
  const added = useAddedApps().has(app);
  const { steps, link, note } = HOW_TO[app];
  const mail = link?.href.startsWith("mailto:");
  return (
    <section className="p-4.5 @2xl/main:p-6 @4xl/main:p-8">
      <h2 className={heading}>
        {added ? "Get a newer file" : "How to get it"}
      </h2>
      <ol className="mt-1 divide-y @4xl/main:mt-2.5">
        {steps.map(({ title, detail, path }, i) => (
          <li
            key={title}
            className="flex items-start gap-3.5 py-3.5 @4xl/main:py-4.5"
          >
            <span
              aria-hidden
              className="text-muted-foreground w-3.5 shrink-0 font-mono text-sm leading-[22px]"
            >
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-foreground text-[15px] leading-[22px] font-semibold">
                {title}
              </p>
              {detail && (
                <p className="text-muted-foreground text-sm">{detail}</p>
              )}
              {path && (
                <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
                  {path.map((place, at) => (
                    <span key={place} className="flex items-center gap-1.5">
                      {place}
                      {at < path.length - 1 && (
                        <ChevronRight
                          aria-label="then"
                          className="text-muted-foreground size-3"
                        />
                      )}
                    </span>
                  ))}
                </p>
              )}
            </div>
            {i === 0 && link && (
              <ButtonLink
                href={link.href}
                variant="outline"
                size="sm"
                className="self-center"
                {...(mail
                  ? {}
                  : { target: "_blank", rel: "noopener noreferrer" })}
              >
                {link.label}
                {!mail && <ExternalLink />}
              </ButtonLink>
            )}
          </li>
        ))}
      </ol>
      {note && (
        <p className="text-muted-foreground mt-1 text-[13px] leading-[18px]">
          {note}
        </p>
      )}
    </section>
  );
}

/**
 * The first step: getting the export and adding it, side by side. On a phone
 * adding comes first, for the people who already have it.
 */
export function FileCard({
  app,
  title,
  aside,
  children,
}: {
  app: UploadApp;
  title?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="bg-card flex flex-col-reverse divide-y divide-y-reverse overflow-hidden rounded-[20px] border @4xl/main:grid @4xl/main:grid-cols-2 @4xl/main:divide-x @4xl/main:divide-y-0 @4xl/main:rounded-3xl">
      <HowToGetIt app={app} />
      <section className="flex min-w-0 flex-col gap-3.5 p-4.5 @2xl/main:p-6 @4xl/main:gap-5 @4xl/main:p-8">
        <div className="flex items-center justify-between gap-3">
          <h2 className={heading}>
            {title ?? (
              <>
                <span className="@4xl/main:hidden">Got the zip? </span>
                Add it here
              </>
            )}
          </h2>
          {aside}
        </div>
        {children}
        <PrivacyFacts app={app} />
      </section>
    </div>
  );
}
