"use client";

import type { ReactNode } from "react";
import { format } from "date-fns";
import { ArrowRight, Check, Plus } from "lucide-react";

import { AppLogo } from "@/components/AppLogo";
import { SWIPE_RANK_LIVE } from "@/lib/swipe-rank/launch";
import { PlatformRequestDialog } from "@/components/inquiries/PlatformRequestDialog";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";

import {
  APP_NAMES,
  useAddedApps,
  type AddedApp,
  type UploadApp,
} from "./_components/apps";
import { UploadHeader } from "./_components/UploadHeader";

const FUNNEL = [
  { label: "Swipes", bar: "w-[90%]" },
  { label: "Likes", bar: "w-[56%] opacity-70" },
  { label: "Matches", bar: "w-[21%] opacity-50" },
  { label: "Chats", bar: "w-[11%] opacity-35" },
];

const MAIN_APPS = [
  {
    app: "tinder",
    shows: [
      "Match rate",
      "Swipe funnel",
      ...(SWIPE_RANK_LIVE ? ["SwipeRank"] : []),
      "Conversations",
    ],
    sketch: (
      <div className="flex flex-col gap-[7px]">
        {FUNNEL.map(({ label, bar }) => (
          <div key={label} className="flex items-center gap-3">
            <span className="w-[72px] text-[13px]">{label}</span>
            <span className="flex-1">
              <span
                className={`bg-primary block h-[22px] rounded-[6px] ${bar}`}
              />
            </span>
          </div>
        ))}
      </div>
    ),
  },
  {
    app: "hinge",
    shows: [
      "Who liked first",
      "When you like",
      "Conversation length",
      "From match to date",
    ],
    sketch: (
      <div className="flex flex-col gap-3.5">
        <div className="flex h-[52px] gap-[3px]">
          <span className="bg-primary flex-[62] rounded-l-lg rounded-r-[3px]" />
          <span className="bg-primary flex-[38] rounded-l-[3px] rounded-r-lg opacity-30" />
        </div>
        <div className="flex justify-between text-sm">
          <span>You liked first</span>
          <span>They liked first</span>
        </div>
      </div>
    ),
  },
] as const;

// The phone rows share the cards' logo size, so all the names line up.
const ROW_LOGO =
  "size-11 rounded-[11px] @3xl/main:size-10 @3xl/main:rounded-[10px]";

/** The first step of the upload: pick an app, or see what is already in. */
export function UploadPicker() {
  const added = useAddedApps();
  const missing = MAIN_APPS.filter(({ app }) => !added.has(app));
  const addedApps = (
    <ul className="grid gap-3 @3xl/main:grid-cols-2 @3xl/main:gap-4">
      {[...added].map(([app, data]) => (
        <AddedCard key={app} app={app} data={data} />
      ))}
    </ul>
  );
  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col">
      <UploadHeader
        title={
          !added.size
            ? "Pick your dating app"
            : missing.length
              ? "Add another app"
              : "Your apps"
        }
        offerSignIn={added.size === 0}
      />

      {missing.length === 0 ? (
        <div className="mt-[18px] @3xl/main:mt-7">{addedApps}</div>
      ) : (
        <ul
          className={cn(
            "mt-[18px] grid gap-3 @3xl/main:mt-7 @3xl/main:gap-4",
            missing.length > 1 && "@3xl/main:grid-cols-2",
          )}
        >
          {missing.map(({ app, shows, sketch }) => {
            const name = APP_NAMES[app];
            return (
              <li
                key={app}
                className="bg-card flex flex-col gap-3.5 rounded-[18px] border p-4 shadow-xs @3xl/main:gap-[22px] @3xl/main:rounded-[20px] @3xl/main:p-6"
              >
                <div className="flex items-center gap-3 @3xl/main:gap-3.5">
                  <AppLogo
                    app={app}
                    className="size-11 rounded-[11px] @3xl/main:size-[52px] @3xl/main:rounded-xl"
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg leading-6 font-bold tracking-[-0.02em] @3xl/main:text-2xl">
                      {name}
                    </h2>
                    <p className="text-muted-foreground text-[13px] leading-5 @3xl/main:hidden">
                      {shows.slice(0, 2).join(" · ")}
                    </p>
                  </div>
                </div>
                <div
                  className={cn(
                    "hidden gap-x-10 gap-y-[22px] @3xl/main:grid",
                    missing.length === 1 && "grid-cols-2 items-center",
                  )}
                >
                  <div
                    aria-hidden="true"
                    className="text-muted-foreground flex h-28 flex-col justify-center"
                  >
                    {sketch}
                  </div>
                  <ul
                    className={cn(
                      "grid grid-cols-2 gap-x-4 gap-y-2",
                      missing.length > 1 && "border-t pt-[18px]",
                    )}
                  >
                    {shows.map((item) => (
                      <li
                        key={item}
                        className="flex items-center gap-2 text-sm"
                      >
                        <Check
                          aria-hidden="true"
                          className="text-primary size-3.5 shrink-0"
                        />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex gap-2 *:flex-1 @3xl/main:justify-end @3xl/main:*:flex-none">
                  <ButtonLink href={`/upload/${app}`}>
                    Add {name}
                    <ArrowRight aria-hidden="true" />
                  </ButtonLink>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {added.size > 0 && missing.length > 0 && (
        <>
          <SectionTitle>Your apps</SectionTitle>
          {addedApps}
        </>
      )}

      <SectionTitle>More apps</SectionTitle>
      <ul className="bg-card divide-y rounded-[18px] border shadow-xs">
        {!added.has("raya") && (
          <MoreRow
            logo={<AppLogo app="raya" className={ROW_LOGO} />}
            name="Raya"
          >
            <ButtonLink
              href="/upload/raya"
              variant="outline"
              aria-label="Add Raya"
            >
              Add
            </ButtonLink>
          </MoreRow>
        )}
        <MoreRow
          logo={<AppLogo app="bumble" className={ROW_LOGO} />}
          name="Bumble"
          note="Coming soon"
        >
          <ButtonLink
            href="/upload/bumble"
            variant="outline"
            aria-label="Notify me about Bumble"
          >
            Notify me
          </ButtonLink>
        </MoreRow>
        <MoreRow
          logo={
            <span className="text-muted-foreground border-muted-foreground/40 grid size-11 shrink-0 place-items-center rounded-[11px] border border-dashed @3xl/main:size-10 @3xl/main:rounded-[10px]">
              <Plus aria-hidden="true" className="size-4" />
            </span>
          }
          name="Another app"
        >
          <PlatformRequestDialog
            trigger={<Button variant="outline">Request it</Button>}
          />
        </MoreRow>
      </ul>

      <p className="text-muted-foreground mt-5 text-sm">
        SwipeStats is not affiliated with these apps.
      </p>
    </div>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mt-[22px] mb-2.5 text-[17px] font-bold tracking-[-0.02em] @3xl/main:mt-7 @3xl/main:mb-3">
      {children}
    </h2>
  );
}

const month = (date: Date) => format(new Date(date), "MMM yyyy");

/** An app that is already in: the person's own totals instead of a sample. */
function AddedCard({ app, data }: { app: UploadApp; data: AddedApp }) {
  const name = APP_NAMES[app];
  const figures = [
    { label: "Likes sent", value: data.likes },
    { label: "Matches", value: data.matches },
    { label: "Messages sent", value: data.messages },
  ].filter(({ value }) => value !== null);
  return (
    <li className="bg-card flex flex-col gap-4 rounded-[18px] border p-4 shadow-xs @3xl/main:p-5">
      <div className="flex items-center gap-3">
        <AppLogo app={app} className="size-11 rounded-[11px]" />
        <div className="min-w-0 flex-1">
          <h3 className="text-lg leading-6 font-bold tracking-[-0.02em]">
            {name}
          </h3>
          <p className="text-muted-foreground text-[13px] leading-5">
            {data.first && data.last && (
              <>
                {month(data.first)} to {month(data.last)} ·{" "}
              </>
            )}
            Updated {format(new Date(data.updatedAt), "MMM d, yyyy")}
          </p>
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-3">
        {figures.map(({ label, value }) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-muted-foreground text-[13px] leading-5">
              {label}
            </dt>
            <dd className="text-xl leading-7 font-bold tracking-[-0.03em] tabular-nums">
              {value?.toLocaleString("en-US")}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex gap-2 *:flex-1">
        <ButtonLink href={`/upload/${app}`} variant="outline">
          Update
        </ButtonLink>
        <ButtonLink href={data.href}>Open {name}</ButtonLink>
      </div>
    </li>
  );
}

function MoreRow({
  logo,
  name,
  note,
  children,
}: {
  logo: ReactNode;
  name: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 px-4 py-3 @3xl/main:gap-3.5 @3xl/main:px-5 @3xl/main:py-3.5">
      {logo}
      <div className="min-w-0 flex-1">
        <p className="leading-[22px] font-semibold">{name}</p>
        {note && (
          <p className="text-muted-foreground text-[13px] leading-5">{note}</p>
        )}
      </div>
      <div className="flex gap-2 max-[359px]:flex-col">{children}</div>
    </li>
  );
}
