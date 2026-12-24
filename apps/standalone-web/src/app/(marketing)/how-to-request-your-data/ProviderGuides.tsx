"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Mail } from "lucide-react";
import { AppLogo } from "@/components/AppLogo";
import { withInternalUtm } from "@/lib/cta-links";
import { cn } from "@/components/ui/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAnalytics } from "@/contexts/AnalyticsProvider";
import { marketingButton } from "../_components/marketing-ui";

const UPLOAD_HREF = "/upload";

type DataRequestProvider = "tinder" | "hinge" | "bumble" | "raya";

function TrackedOfficialLink({
  provider,
  source,
  href,
  children,
  className,
  ...props
}: Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "onClick"> & {
  provider: DataRequestProvider;
  source: "step_link" | "deleted_account_help";
  href: string;
}) {
  const { trackEvent } = useAnalytics();

  return (
    <a
      {...props}
      href={href}
      className={cn("ss-link", className)}
      onClick={() =>
        trackEvent("data_request_official_link_clicked", {
          provider,
          source,
          destinationUrl: href,
        })
      }
    >
      {children}
    </a>
  );
}

function InlineCode({ children }: { children: React.ReactNode }) {
  return (
    <code className="border-border bg-muted text-foreground rounded-[5px] border px-1.5 py-px font-mono text-[0.85em] whitespace-nowrap">
      {children}
    </code>
  );
}

type Step = { title: string; desc: React.ReactNode };

type Provider = {
  id: DataRequestProvider;
  name: string;
  meta: string;
  summary: React.ReactNode;
  steps: Step[];
  primaryCta: { label: string; href: string };
  secondaryCta: { label: string; href: string };
  note?: React.ReactNode;
};

const providers: Provider[] = [
  {
    id: "tinder",
    name: "Tinder",
    meta: "Easiest · 24–48h",
    summary: (
      <>
        Beginner friendly. Your export arrives by email in 24–48 hours as a{" "}
        <InlineCode>tinder.json</InlineCode> file.
      </>
    ),
    steps: [
      {
        title: "Go to Tinder's data download page",
        desc: (
          <>
            Open{" "}
            <TrackedOfficialLink
              provider="tinder"
              source="step_link"
              href="https://account.gotinder.com/data"
              target="_blank"
              rel="noopener noreferrer"
            >
              account.gotinder.com/data
            </TrackedOfficialLink>{" "}
            and sign in with the same method you use for Tinder (phone, Google,
            Facebook, or Apple).
          </>
        ),
      },
      {
        title: "Confirm your account and submit the request",
        desc: "Verify your identity if prompted, then request your personal data. Tinder begins compiling your full export.",
      },
      {
        title: "Wait for the download email",
        desc: (
          <>
            Within <strong>24–48 hours</strong> you&apos;ll get an email with a
            secure link to download your <InlineCode>tinder.json</InlineCode>{" "}
            file. The link expires, so grab it promptly.
          </>
        ),
      },
      {
        title: "Upload it to SwipeStats",
        desc: "Come back here and drop the file in. Your insights generate instantly. No waiting.",
      },
    ],
    primaryCta: {
      label: "Request from Tinder",
      href: "https://account.gotinder.com/data",
    },
    secondaryCta: { label: "I have my file: upload", href: UPLOAD_HREF },
    note: (
      <>
        <strong className="text-foreground">Deleted your account?</strong> You
        can still request your data through{" "}
        <TrackedOfficialLink
          provider="tinder"
          source="deleted_account_help"
          href="https://www.help.tinder.com/hc/en-us/articles/115005626726-How-do-I-request-a-copy-of-my-personal-data"
          target="_blank"
          rel="noopener noreferrer"
        >
          Tinder&apos;s contact form
        </TrackedOfficialLink>
        .
      </>
    ),
  },
  {
    id: "hinge",
    name: "Hinge",
    meta: "In-app · 24–48h",
    summary:
      "Requested inside the Hinge app, in Account Settings. Delivered by email in 24–48 hours.",
    steps: [
      {
        title: "Open Hinge and go to your profile",
        desc: (
          <>
            Sign in, then tap your <strong>photo icon</strong> on the far right
            of the navigation bar.
          </>
        ),
      },
      {
        title: "Tap Account Settings → Download My Data",
        desc: (
          <>
            Inside Account Settings you&apos;ll find the{" "}
            <strong>Download My Data</strong> option.
          </>
        ),
      },
      {
        title: "Select your country and confirm",
        desc: (
          <>
            Choose your country, tap <strong>Download My Data</strong> again,
            confirm your email address, and tap Submit.
          </>
        ),
      },
      {
        title: "Wait for the email, then upload",
        desc: (
          <>
            Within <strong>24–48 hours</strong> Hinge emails your export. Bring
            it back here to see your insights.
          </>
        ),
      },
    ],
    primaryCta: {
      label: "Hinge's official guide",
      href: "https://hingeapp.zendesk.com/hc/en-us/articles/360004792234-Data-Requests",
    },
    secondaryCta: { label: "I have my file: upload", href: UPLOAD_HREF },
  },
  {
    id: "raya",
    name: "Raya",
    meta: "Manual · timing varies",
    summary:
      "A manual request to Raya support. Timing varies, and your data comes back as a ZIP archive.",
    steps: [
      {
        title: "Email Raya support",
        desc: (
          <>
            Contact{" "}
            <TrackedOfficialLink
              provider="raya"
              source="step_link"
              href="mailto:members@rayatheapp.com?subject=Personal%20data%20request"
            >
              members@rayatheapp.com
            </TrackedOfficialLink>{" "}
            from the email address connected to your Raya account.
          </>
        ),
      },
      {
        title: "Ask for a copy of your personal data",
        desc: "Tell Raya support that you want to download the personal data associated with your account. They may reply to confirm the request.",
      },
      {
        title: "Wait for Raya to compile the archive",
        desc: "This is a manual process, so timing varies. Raya sends the completed ZIP archive back in the support email thread.",
      },
      {
        title: "Upload the ZIP to SwipeStats",
        desc: "Bring the archive straight to the Raya uploader. SwipeStats removes direct identifiers and unsupported message details in your browser.",
      },
    ],
    primaryCta: {
      label: "Email Raya support",
      href: "mailto:members@rayatheapp.com?subject=Personal%20data%20request",
    },
    secondaryCta: { label: "I have my ZIP: upload", href: "/upload/raya" },
    note: (
      <>
        <strong className="text-foreground">No self-service portal yet.</strong>{" "}
        Raya handled our latest data request manually through its support team.
      </>
    ),
  },
  {
    id: "bumble",
    name: "Bumble",
    meta: "Slower · up to 30d",
    summary:
      "A manual request via Bumble's support form that can take up to 30 days. Bumble uploads are coming soon: request now so your file is ready.",
    steps: [
      {
        title: "Open Bumble's data request form",
        desc: (
          <>
            Go to{" "}
            <TrackedOfficialLink
              provider="bumble"
              source="step_link"
              href="https://support.bumble.com/hc/en-us/requests/new"
              target="_blank"
              rel="noopener noreferrer"
            >
              Bumble&apos;s contact form
            </TrackedOfficialLink>{" "}
            and choose <strong>&quot;Request my data&quot;</strong> as the
            reason.
          </>
        ),
      },
      {
        title: "Fill in your account details",
        desc: "Provide the email or phone number tied to your Bumble account so they can match the request.",
      },
      {
        title: "Wait, this one is slow",
        desc: (
          <>
            Processing can take <strong>up to 30 days</strong>. We recommend
            setting a calendar reminder to check your inbox.
          </>
        ),
      },
      {
        title: "Upload when it arrives",
        desc: (
          <>
            Once you receive your export, bring it here.{" "}
            <strong>Bumble support is coming soon</strong>. Join the waitlist to
            be notified.
          </>
        ),
      },
    ],
    primaryCta: {
      label: "Request from Bumble",
      href: "https://support.bumble.com/hc/en-us/requests/new",
    },
    secondaryCta: {
      label: "Join the Bumble waitlist",
      href: "/upload/bumble",
    },
    note: (
      <>
        <strong className="text-foreground">Note:</strong> if your Bumble
        profile has been deleted for more than 28 days, data retrieval may not
        be possible.
      </>
    ),
  },
];

/* ----------------------------------------------------------- panel */

function ProviderPanel({ provider }: { provider: Provider }) {
  const { trackEvent } = useAnalytics();
  const isExternal = !provider.primaryCta.href.startsWith("mailto:");

  return (
    <div className="flex flex-wrap gap-x-24 gap-y-10 pt-8">
      <div className="flex max-w-[380px] min-w-0 flex-[1_1_300px] flex-col gap-4">
        <p className="ss-label ss-label-rose">{provider.meta}</p>
        <h3 className="ss-heading flex items-center gap-3 text-[30px] leading-9">
          <AppLogo app={provider.id} className="size-9 rounded-[10px]" />
          {provider.name}
        </h3>
        <p className="ss-body">{provider.summary}</p>
        <div className="mt-2 flex flex-wrap gap-2.5">
          <a
            href={provider.primaryCta.href}
            {...(isExternal
              ? { target: "_blank", rel: "noopener noreferrer" }
              : {})}
            onClick={() =>
              trackEvent("data_request_official_link_clicked", {
                provider: provider.id,
                source: "primary_cta",
                destinationUrl: provider.primaryCta.href,
              })
            }
            className={marketingButton({ variant: "primary" })}
          >
            {provider.primaryCta.label}
            {isExternal ? (
              <ExternalLink className="h-4 w-4" aria-hidden />
            ) : (
              <Mail className="h-4 w-4" aria-hidden />
            )}
          </a>
          <Link
            href={withInternalUtm(provider.secondaryCta.href, {
              medium: "data_request_provider_guide",
              campaign:
                provider.id === "bumble" ? "bumble_waitlist" : "upload_data",
              content: provider.id,
            })}
            onClick={() => {
              if (provider.id !== "bumble") {
                trackEvent("data_request_upload_clicked", {
                  provider: provider.id,
                  source: "provider_guide",
                });
              }
            }}
            className={marketingButton({ variant: "ghost" })}
          >
            {provider.secondaryCta.label}
          </Link>
        </div>
        {provider.note && (
          <p className="ss-body mt-2 text-[14px] leading-[22px]">
            {provider.note}
          </p>
        )}
      </div>

      <ol className="m-0 min-w-0 flex-[2_1_480px] list-none p-0">
        {provider.steps.map((step, i) => (
          <li
            key={step.title}
            className="border-border flex gap-6 border-t py-[22px] last:border-b"
          >
            <span className="ss-mono text-primary w-7 flex-none pt-1 text-[13px]">
              {String(i + 1).padStart(2, "0")}
            </span>
            <div className="min-w-0">
              <h4 className="ss-heading text-[18px] leading-7">{step.title}</h4>
              <p className="ss-body mt-1.5">{step.desc}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ----------------------------------------------------------- switcher */

export function ProviderGuides() {
  const { trackEvent } = useAnalytics();
  const [selected, setSelected] = useState<DataRequestProvider>("tinder");

  // The page is static, so a link such as #hinge can only be read here.
  useEffect(() => {
    const linked = providers.find((p) => `#${p.id}` === window.location.hash);
    if (linked) setSelected(linked.id);
  }, []);

  return (
    <Tabs<DataRequestProvider>
      value={selected}
      onValueChange={(provider) => {
        setSelected(provider);
        trackEvent("upload_provider_selected", {
          provider,
          source: "instructions_page",
        });
      }}
      className="relative w-full gap-0"
    >
      {providers.map((p) => (
        <span
          key={p.id}
          id={p.id}
          aria-hidden
          className="absolute top-0 scroll-mt-64"
        />
      ))}
      <TabsList className="h-11 w-full sm:w-fit">
        {providers.map((p) => (
          <TabsTrigger
            key={p.id}
            value={p.id}
            className="px-2 text-[14px] sm:px-[18px]"
          >
            <AppLogo app={p.id} />
            {p.name}
          </TabsTrigger>
        ))}
      </TabsList>
      {providers.map((p) => (
        <TabsContent key={p.id} value={p.id}>
          <ProviderPanel provider={p} />
        </TabsContent>
      ))}
    </Tabs>
  );
}
