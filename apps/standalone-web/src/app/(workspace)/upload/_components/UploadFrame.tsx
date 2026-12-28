"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import { AppLogo } from "@/components/AppLogo";
import { cn } from "@/components/ui/lib/utils";

import { APP_NAMES, useAddedApps, type UploadApp } from "./apps";

const STEPS = ["Your file", "Preview", "Upload"];

function Steps({ at }: { at: number }) {
  return (
    <ol className="mt-4.5 flex items-center gap-2.5 @2xl/main:mt-6.5 @2xl/main:gap-3.5">
      {STEPS.map((title, i) => {
        const n = i + 1;
        const done = n < at;
        const current = n === at;
        return (
          <Fragment key={title}>
            {i > 0 && (
              <li
                aria-hidden
                className="bg-border h-[1.5px] flex-1 @2xl/main:w-11 @2xl/main:flex-none"
              />
            )}
            <li
              aria-current={current ? "step" : undefined}
              className={cn(
                "flex items-center gap-2 text-[15px] whitespace-nowrap",
                current
                  ? "text-foreground font-semibold"
                  : "text-muted-foreground font-medium",
              )}
            >
              <span
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-full text-[12.5px] font-semibold",
                  done || current ? "bg-primary text-white" : "border-[1.5px]",
                )}
              >
                {done ? (
                  <Check
                    className="size-3.5"
                    strokeWidth={3}
                    aria-label="Done"
                  />
                ) : (
                  n
                )}
              </span>
              {title}
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}

const changeApp =
  "text-primary text-[15px] font-semibold whitespace-nowrap hover:underline";

/** Every app's upload page: the app, the steps, and the current one's card. */
export function UploadFrame({
  app,
  title,
  step,
  children,
}: {
  app: UploadApp;
  title?: string;
  /** Left out where there is nothing to upload yet. */
  step?: 1 | 2 | 3;
  children: ReactNode;
}) {
  const added = useAddedApps().has(app);
  const canChangeApp = step === undefined || step === 1;
  return (
    <div>
      <header className="flex items-center gap-4.5">
        <AppLogo
          app={app}
          className="hidden size-13 rounded-[14px] @2xl/main:flex"
        />
        <h1 className="text-foreground min-w-0 flex-1 text-[clamp(29px,4vw,44px)] leading-[1.03] font-bold tracking-[-0.035em]">
          {title ?? `${added ? "Update" : "Add"} your ${APP_NAMES[app]} data`}
        </h1>
        {canChangeApp && (
          <Link
            href="/upload"
            className={cn(changeApp, "hidden @2xl/main:block")}
          >
            Change app
          </Link>
        )}
      </header>
      {step && <Steps at={step} />}
      <div className="mt-5">{children}</div>
      {canChangeApp && (
        <p className="mt-5 text-center @2xl/main:hidden">
          <Link href="/upload" className={changeApp}>
            Change app
          </Link>
        </p>
      )}
    </div>
  );
}
