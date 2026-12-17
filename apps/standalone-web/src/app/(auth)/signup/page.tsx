import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthShell, inkRose } from "../AuthShell";
import { SignUpForm } from "./SignUpForm";

export const metadata: Metadata = {
  title: "Sign Up",
  description:
    "Create your SwipeStats account and start analyzing your dating profile.",
};

const FIELDS = [
  { label: "Username", required: true },
  { label: "Password", required: true },
  { label: "Name", required: false },
  { label: "Email, only for password reset", required: false },
];

export default function SignUpPage() {
  return (
    <AuthShell
      aside={
        <>
          <p className={`ss-label ${inkRose}`}>Private by default</p>
          <p className="ss-display text-[72px]">No email needed.</p>
          <p className="ss-lede">
            A username and password are all it takes. We give your account a
            temporary address, so nothing ties it to you unless you choose to.
          </p>
          <ul className="flex flex-col">
            {FIELDS.map((f) => (
              <li
                key={f.label}
                className="flex justify-between gap-4 border-t border-[var(--ink-border)] py-3.5 text-[15px] last:border-b"
              >
                <span>{f.label}</span>
                <span
                  className={`ss-mono text-xs ${f.required ? inkRose : "text-[var(--ink-muted-foreground)]"}`}
                >
                  {f.required ? "REQUIRED" : "OPTIONAL"}
                </span>
              </li>
            ))}
          </ul>
        </>
      }
    >
      <Suspense fallback={<div className="min-h-[500px]" />}>
        <SignUpForm />
      </Suspense>
    </AuthShell>
  );
}
