import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthShell, inkRose } from "../AuthShell";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your SwipeStats account to access your insights.",
};

const DEMO = [
  { label: "Matches", value: "4,345" },
  { label: "Sent", value: "4,733" },
  { label: "Opens", value: "13,026" },
];

export default function SignInPage() {
  return (
    <AuthShell
      aside={
        <>
          <p className={`ss-label ${inkRose}`}>
            Demo profile · Tinder · all time
          </p>
          <p className="ss-display text-[72px]">19.9%</p>
          <p className="ss-lede">
            match rate, from 38,608 swipes. Sign in to keep your own numbers,
            add life events and compare against 12,000+ profiles.
          </p>
          <div className="ss-cells grid-cols-3">
            {DEMO.map((s) => (
              <div key={s.label} className="flex flex-col gap-2 px-5 py-[18px]">
                <p className="ss-label">{s.label}</p>
                <p className="ss-num text-[28px]">{s.value}</p>
              </div>
            ))}
          </div>
        </>
      }
    >
      <Suspense fallback={<div className="min-h-[400px]" />}>
        <SignInForm />
      </Suspense>
    </AuthShell>
  );
}
