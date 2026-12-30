"use client";

import { ChevronRight, ExternalLink, ShieldCheck } from "lucide-react";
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
 * What the extractors in lib/upload take out in the browser. Keep these in
 * step with that code. The preview step shows what is left to send.
 */
const REMOVED: Partial<Record<UploadApp, string>> = {
  tinder: "Name, email, phone number and exact location",
  hinge: "Name, email, phone number, IP addresses and exact location",
  raya: "Name, email, contacts and exact location",
};

const EXTRACTOR_CODE =
  "https://github.com/Boe-Ventures/swipestats.io/tree/main/apps/standalone-web/src/lib/upload";

function RemovedFirst({ app }: { app: UploadApp }) {
  const removed = REMOVED[app];
  if (!removed) return null;
  return (
    <div className="flex items-start gap-3 text-sm">
      <ShieldCheck
        aria-hidden
        className="text-primary mt-px size-4.5 shrink-0"
      />
      <div>
        <p className="text-foreground font-semibold">
          Removed in your browser, before upload
        </p>
        <p className="text-muted-foreground">
          {removed}. <HelpLink href={EXTRACTOR_CODE}>See the code</HelpLink>
        </p>
      </div>
    </div>
  );
}

function HelpLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="hover:text-foreground whitespace-nowrap underline underline-offset-2"
    >
      {children}
    </a>
  );
}

const EMAIL_STEP = {
  title: "Wait for the email",
  detail: "24 to 48 hours, with a link to your zip",
};

const ADD_STEP = {
  title: "Add the whole zip here",
  detail: "No need to unzip it. You get a preview before anything is uploaded",
};

const HOW_TO: Record<UploadApp, HowTo> = {
  tinder: {
    steps: [
      { title: "Request your data", detail: "On Tinder's website, signed in" },
      EMAIL_STEP,
      ADD_STEP,
      {
        title: "See your insights",
        detail: "Swipe patterns, match rate and how you compare",
      },
    ],
    link: { href: "https://account.gotinder.com/data", label: "Open Tinder" },
    note: (
      <>
        <strong className="text-foreground font-semibold">
          Deleted your account?
        </strong>{" "}
        Request your data through{" "}
        <HelpLink href="https://www.help.tinder.com/hc/en-us/requests/new">
          Tinder&apos;s contact form
        </HelpLink>
        .
      </>
    ),
  },
  hinge: {
    steps: [
      {
        title: "Request your data",
        path: ["Your photo", "Account Settings", "Download My Data"],
      },
      EMAIL_STEP,
      ADD_STEP,
      {
        title: "See your insights",
        detail: "Likes, matches and how your chats go",
      },
    ],
    note: (
      <>
        <strong className="text-foreground font-semibold">
          Deleted your account?
        </strong>{" "}
        Ask for your data through{" "}
        <HelpLink href="https://help.hinge.co/hc/en-us">Hinge support</HelpLink>
        .
      </>
    ),
  },
  raya: {
    steps: [
      { title: "Request your data", detail: "By email to Raya support" },
      { title: "Wait for the reply", detail: "Raya support sends a zip" },
      ADD_STEP,
      {
        title: "See your insights",
        detail: "Likes, matches and activity over time",
      },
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
        {added
          ? "Get a newer file"
          : app === "bumble"
            ? "How to get it"
            : "How it works"}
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
        <RemovedFirst app={app} />
      </section>
    </div>
  );
}
