"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ShieldCheck } from "lucide-react";

export function TinderEducationalContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Keep update mode and the source when moving on to the upload page.
  const handleReady = () => {
    const next = new URLSearchParams();
    for (const key of ["update", "source"]) {
      const value = searchParams.get(key);
      if (value) next.set(key, value);
    }
    const query = next.toString();
    router.push(query ? `/upload/tinder?${query}` : "/upload/tinder");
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
            <span className="bg-brand-100 text-primary flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold sm:h-8 sm:w-8 sm:text-base">
              1
            </span>
            <div className="flex-1 space-y-0.5">
              <p className="text-foreground text-sm font-medium">
                Request your data from{" "}
                <a
                  href="https://account.gotinder.com/data"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline decoration-2 hover:no-underline"
                >
                  Tinder&apos;s website
                </a>
              </p>
              <p className="text-muted-foreground text-xs">
                It typically takes 24-48 hours to receive your data file by
                email
              </p>
            </div>
          </li>

          {/* Step 2 */}
          <li className="flex gap-3 sm:gap-4">
            <span className="bg-brand-100 text-primary flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold sm:h-8 sm:w-8 sm:text-base">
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
            <span className="bg-brand-100 text-primary flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold sm:h-8 sm:w-8 sm:text-base">
              3
            </span>
            <div className="flex-1 space-y-0.5">
              <p className="text-foreground text-sm font-medium">
                Explore your insights
              </p>
              <p className="text-muted-foreground text-xs">
                See your swipe patterns, match rates, and how you stack up
                against others
              </p>
            </div>
          </li>
        </ol>

        {/* Privacy callout */}
        <div className="bg-brand-50 mt-4 flex items-start gap-2 rounded-md p-3">
          <ShieldCheck className="text-primary h-5 w-5 shrink-0" />
          <p className="text-brand-700 text-xs">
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

        {/* Additional help */}
        <div className="border-border mt-4 border-t pt-3">
          <p className="text-muted-foreground text-xs">
            <strong>Deleted your account?</strong> You can still request your
            data through{" "}
            <a
              href="https://www.help.tinder.com/hc/en-us/articles/115005626726-How-do-I-request-a-copy-of-my-personal-data"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline hover:no-underline"
            >
              Tinder&apos;s contact form
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
