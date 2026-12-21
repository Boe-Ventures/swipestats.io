"use client";

import { ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";

export function RayaEducationalContent() {
  const router = useRouter();

  return (
    <div className="space-y-4">
      <div className="flex justify-center">
        <Button size="lg" onClick={() => router.push("/upload/raya")}>
          Ready to upload? Let&apos;s go
        </Button>
      </div>

      <div className="dark:bg-card border-border rounded-lg border bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-foreground mb-4 text-lg font-semibold">
          How it works
        </h2>
        <ol className="space-y-4">
          {[
            [
              "Request your data from Raya",
              "Download the ZIP archive Raya provides when your request is ready.",
            ],
            [
              "Upload the ZIP archive",
              "Your name, email, message text, contacts, usernames, and coordinates are removed in your browser.",
            ],
            [
              "Explore your Raya activity",
              "See likes, passes, matched outcomes, sent messages, and how your activity changes over time.",
            ],
          ].map(([title, description], index) => (
            <li key={title} className="flex gap-3 sm:gap-4">
              <span className="bg-ink flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white sm:h-8 sm:w-8 sm:text-base">
                {index + 1}
              </span>
              <div className="flex-1 space-y-0.5">
                <p className="text-foreground text-sm font-medium">{title}</p>
                <p className="text-muted-foreground text-xs">{description}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="bg-muted mt-4 flex items-start gap-2 rounded-md p-3">
          <ShieldCheck className="text-foreground h-5 w-5 shrink-0" />
          <p className="text-muted-foreground text-xs">
            <strong>Format-aware privacy:</strong> Raya does not include
            conversation IDs or received messages in this export. SwipeStats
            keeps only daily sent-message counts and never uploads message
            bodies or counterpart identifiers.
          </p>
        </div>
      </div>
    </div>
  );
}
