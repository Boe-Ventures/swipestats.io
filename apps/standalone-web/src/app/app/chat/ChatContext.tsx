"use client";
import { BarChart3, Check, Heart, Plus, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { cn } from "@/components/ui/lib/utils";
import type { Profile } from "./types";
export function ContextPanel({
  profiles,
  loading,
  error,
  tier,
}: {
  profiles: Profile[];
  loading: boolean;
  error: boolean;
  tier?: string;
}) {
  return (
    <aside className="bg-muted/10 hidden w-[260px] shrink-0 flex-col border-l xl:flex">
      <div className="px-5 pt-6">
        <div className="text-muted-foreground text-[10px] font-semibold tracking-[0.16em] uppercase">
          In this conversation
        </div>
        <h2 className="mt-3 text-sm font-semibold">Grounded in your story</h2>
        <p className="text-muted-foreground mt-2 text-xs leading-6">
          Your exports give us the facts.
          <br />
          You bring the context.
        </p>
      </div>
      <div className="mx-5 mt-6 border-t pt-5">
        <div className="text-muted-foreground mb-3 text-[10px] font-semibold tracking-wider uppercase">
          Connected data
        </div>
        {loading && <div className="bg-muted h-16 animate-pulse rounded-xl" />}
        {error && (
          <p className="text-muted-foreground text-xs">
            Your profiles could not be loaded.
          </p>
        )}
        {profiles.map((p) => (
          <Link
            href={p.href}
            key={p.id}
            className="bg-background mb-2 flex items-center gap-3 rounded-xl border p-3 transition-colors hover:border-rose-200"
          >
            <span
              className={cn(
                "grid size-8 shrink-0 place-items-center rounded-lg",
                p.provider === "TINDER"
                  ? "bg-rose-50 text-rose-500 dark:bg-rose-950/30"
                  : "bg-violet-50 text-violet-500 dark:bg-violet-950/30",
              )}
            >
              <Heart className="size-4" />
            </span>
            <span>
              <span className="block text-xs font-medium">
                {p.provider === "TINDER" ? "Tinder" : "Hinge"}
              </span>
              <span className="text-muted-foreground text-[10px]">
                Your imported profile
              </span>
            </span>
            <Check className="ml-auto size-3 text-emerald-500" />
          </Link>
        ))}
        {!loading && !profiles.length && (
          <p className="text-muted-foreground text-xs leading-6">
            No profiles connected yet.
          </p>
        )}
        <Link
          href="/upload"
          className="text-muted-foreground mt-3 flex items-center gap-1.5 text-[11px] hover:text-rose-600"
        >
          <Plus className="size-3.5" /> Add a dating-app export
        </Link>
      </div>
      <div className="mx-5 mt-6 border-t pt-5">
        <div className="text-muted-foreground mb-3 text-[10px] font-semibold tracking-wider uppercase">
          Good to know
        </div>
        <div className="text-muted-foreground space-y-4 text-[11px] leading-5">
          <p className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
            Only your own account data is available to this chat.
          </p>
          <p className="flex items-start gap-2">
            <BarChart3 className="mt-0.5 size-3.5 shrink-0" />
            Answers include source links and call out gaps in your export.
          </p>
          <p className="flex items-start gap-2">
            <Heart className="mt-0.5 size-3.5 shrink-0" />
            Your stats are a starting point, not a measure of your worth.
          </p>
        </div>
      </div>
      <div className="text-muted-foreground mt-auto px-5 pt-8 pb-5 text-[10px]">
        {tier === "FREE"
          ? "One free AI reply · Continue with Plus or Elite"
          : `${tier === "ELITE" ? "Elite" : "Plus"} · Up to 60 replies a day`}
        <span className="mt-1 block opacity-70">
          Private stats and your timeline events
        </span>
      </div>
    </aside>
  );
}
