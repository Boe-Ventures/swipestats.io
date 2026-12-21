"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ShieldCheck } from "lucide-react";

export function HingeEducationalContent() {
  const router = useRouter();

  const handleReady = () => {
    router.push("/upload/hinge");
  };

  return (
    <div className="space-y-4">
      {/* CTA */}
      <div className="flex justify-center">
        <Button size="lg" onClick={handleReady}>
          Ready to upload? Let&apos;s go
        </Button>
      </div>

      {/* How it works */}
      <div className="dark:bg-card border-border rounded-lg border bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-foreground mb-4 text-lg font-semibold">
          How it works
        </h2>

        <ol className="space-y-4">
          {/* Step 1 */}
          <li className="flex gap-3 sm:gap-4">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-purple-100 text-sm font-bold text-purple-600 sm:h-8 sm:w-8 sm:text-base dark:bg-purple-950/40 dark:text-purple-400">
              1
            </span>
            <div className="flex-1 space-y-0.5">
              <p className="text-foreground text-sm font-medium">
                Request your data from the Hinge app
              </p>
              <p className="text-muted-foreground text-xs">
                Go to Settings → Account → Download My Data. You&apos;ll receive
                it via email within 24-48 hours.
              </p>
            </div>
          </li>

          {/* Step 2 */}
          <li className="flex gap-3 sm:gap-4">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-purple-100 text-sm font-bold text-purple-600 sm:h-8 sm:w-8 sm:text-base dark:bg-purple-950/40 dark:text-purple-400">
              2
            </span>
            <div className="flex-1 space-y-0.5">
              <p className="text-foreground text-sm font-medium">
                Upload your file. We strip identifying info first
              </p>
              <p className="text-muted-foreground text-xs">
                Your name, email, and phone are removed in your browser before
                anything is sent to us
              </p>
            </div>
          </li>

          {/* Step 3 */}
          <li className="flex gap-3 sm:gap-4">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-purple-100 text-sm font-bold text-purple-600 sm:h-8 sm:w-8 sm:text-base dark:bg-purple-950/40 dark:text-purple-400">
              3
            </span>
            <div className="flex-1 space-y-0.5">
              <p className="text-foreground text-sm font-medium">
                Explore your insights
              </p>
              <p className="text-muted-foreground text-xs">
                See your activity patterns, match rates, and how you compare to
                others
              </p>
            </div>
          </li>
        </ol>

        {/* Privacy callout */}
        <div className="mt-4 flex items-start gap-2 rounded-md bg-purple-50 p-3 dark:bg-purple-950/40">
          <ShieldCheck className="h-5 w-5 shrink-0 text-purple-600 dark:text-purple-400" />
          <p className="text-xs text-purple-800 dark:text-purple-200">
            <strong>Privacy first:</strong> Direct identifiers (name, email,
            phone, username) are stripped in your browser before upload. Your
            profile is linked to a hashed anonymous ID, keeping your real
            identity private. We&apos;re open source and actively maintain our
            anonymization as data formats evolve.{" "}
            <a
              href="https://github.com/Boe-Ventures/swipestats.io"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium underline hover:no-underline"
            >
              See for yourself
            </a>
            .
          </p>
        </div>

        {/* Detailed instructions */}
        <details className="border-border mt-4 border-t pt-3">
          <summary className="text-muted-foreground hover:text-foreground cursor-pointer text-xs font-semibold">
            Step-by-step instructions for the Hinge app
          </summary>
          <ol className="text-muted-foreground mt-2 ml-4 list-decimal space-y-1 text-xs">
            <li>Sign in to the Hinge app</li>
            <li>Tap your Photo Icon on the far right of the navigation bar</li>
            <li>Tap Account Settings</li>
            <li>Tap Download My Data</li>
            <li>Select your Country</li>
            <li>Tap Download My Data again</li>
            <li>Confirm your email address and tap Submit</li>
          </ol>
        </details>
      </div>
    </div>
  );
}
