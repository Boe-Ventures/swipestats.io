"use client";

import {
  ChartColumn,
  Heart,
  LayoutDashboard,
  MessageSquare,
  ShieldCheck,
  Users,
} from "lucide-react";
import { format } from "date-fns";

import { SwipeStatsMark } from "@/components/ui/SwipeStatsMark";
import { Skeleton } from "@/components/ui/skeleton";
import { photoChangeEffect } from "@/lib/photo-change-effect";
import { useDemoProfile } from "../InsightsShowcase";
import { TinderProfileProvider } from "../insights/tinder/[tinderId]/TinderProfileProvider";
import { MasterActivityChart } from "../insights/tinder/[tinderId]/_components/charts/MasterActivityChart";
import {
  InsightsSummary,
  MatchStallCard,
} from "../insights/tinder/[tinderId]/_components/InsightsSummary";
import { ProfileOverview } from "../insights/tinder/[tinderId]/_components/ProfileOverview";

/** Made-up person, generated for the demo; faces blurred like real uploads. */
const DEMO_PHOTOS = [
  "/demo/demo-photo-3.jpg",
  "/demo/demo-photo-1.jpg",
  "/demo/demo-photo-2.jpg",
  "/demo/demo-photo-4.jpg",
];

const NAV = [
  { label: "Dashboard", icon: LayoutDashboard, current: true },
  { label: "Insights", icon: ChartColumn },
  { label: "Messages", icon: MessageSquare },
  { label: "Profile Compare", icon: Users },
  { label: "Love Stories", icon: Heart },
];

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

/**
 * The home hero's live demo: the real dashboard components in a browser
 * window, filled from the demo profile, with a phone showing its photos.
 */
export function HeroDashboard() {
  const { demoData, containerRef } = useDemoProfile();
  const effect = demoData
    ? photoChangeEffect(demoData.profile.usage, demoData.events)
    : null;

  return (
    <div ref={containerRef} className="relative mx-auto max-w-[1216px]">
      <p className="ss-mono text-muted-foreground absolute -top-7 right-6 hidden text-xs italic md:block">
        Live demo profile ↘
      </p>
      <div className="bg-background overflow-hidden rounded-2xl border text-left shadow-[0_1px_2px_oklch(0_0_0/0.06),0_24px_64px_-16px_oklch(0_0_0/0.22)]">
        <div className="flex items-center gap-3 border-b px-3.5 py-2.5">
          <span className="flex gap-1.5" aria-hidden>
            <i className="size-2.5 rounded-full bg-[#ff5f57]" />
            <i className="size-2.5 rounded-full bg-[#febc2e]" />
            <i className="size-2.5 rounded-full bg-[#28c840]" />
          </span>
          <span className="ss-mono text-muted-foreground flex-1 text-center text-xs">
            swipestats.io/dashboard
          </span>
          <span className="w-12" />
        </div>
        <div className="flex min-h-[640px]">
          <aside className="hidden w-[212px] flex-none flex-col gap-5 border-r px-3 py-4 md:flex">
            <span className="flex items-center gap-2 px-1.5">
              <SwipeStatsMark className="size-6" />
              <span className="text-base font-extrabold tracking-tight">
                SwipeStats
              </span>
            </span>
            <ul className="flex flex-col gap-0.5">
              {NAV.map(({ label, icon: Icon, current }) => (
                <li
                  key={label}
                  className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium ${current ? "bg-muted text-foreground" : "text-muted-foreground"}`}
                >
                  <Icon className="size-4" aria-hidden />
                  {label}
                </li>
              ))}
            </ul>
            <div className="mt-auto flex items-center gap-2.5 rounded-[10px] border p-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- small static demo asset */}
              <img
                src={DEMO_PHOTOS[0]}
                alt="First demo photo, face blurred"
                className="h-12 w-[38px] flex-none rounded-md object-cover"
              />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-[13px] font-semibold">Your photos</span>
                <span className="ss-mono text-muted-foreground text-[11px]">
                  4 · faces blurred
                </span>
              </span>
            </div>
            <p className="ss-mono text-muted-foreground flex gap-1.5 px-1.5 text-[11px] leading-[15px]">
              <ShieldCheck className="size-3.5 flex-none" aria-hidden />
              Names, emails and phones removed before upload
            </p>
          </aside>
          <div className="min-w-0 flex-1 space-y-4 p-4 sm:p-6">
            {demoData ? (
              <TinderProfileProvider
                tinderId={demoData.profile.tinderId}
                initialProfile={demoData.profile}
                initialUsage={demoData.profile.usage}
                initialEvents={demoData.events}
                readonly
              >
                <InsightsSummary compact />
                <MasterActivityChart />
                <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                  <MatchStallCard />
                  <ProfileOverview className="w-full" />
                </div>
              </TinderProfileProvider>
            ) : (
              <>
                <Skeleton className="h-10 w-72" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-[420px] w-full" />
              </>
            )}
          </div>
        </div>
      </div>

      <div
        role="img"
        aria-label="The demo profile on a phone: four photos with faces blurred and the match rate before and after they changed"
        className="absolute top-72 z-10 hidden w-[222px] rounded-[38px] bg-[#0c0c10] p-2 shadow-[inset_0_0_0_1px_oklch(1_0_0/0.08),0_30px_70px_-20px_oklch(0_0_0/0.45)] xl:-right-10 xl:block 2xl:-right-28"
      >
        <div className="bg-background text-foreground flex h-[430px] flex-col overflow-hidden rounded-[30px]">
          <div className="ss-mono flex items-center justify-between px-5 pt-3 pb-1 text-[11px] font-semibold">
            <span>9:41</span>
            <i className="h-[17px] w-[58px] rounded-full bg-[#0c0c10]" />
            <span>5G</span>
          </div>
          <div className="flex flex-1 flex-col gap-2.5 px-3 pt-1.5">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-bold">Your photos</span>
              <span className="ss-label text-[9px]">Tinder</span>
            </div>
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- static demo asset */}
              <img
                src={DEMO_PHOTOS[0]}
                alt=""
                className="block h-[178px] w-full rounded-xl object-cover"
              />
              {effect && (
                <span className="ss-mono absolute bottom-2 left-2 rounded-full bg-black/55 px-2 py-1 text-[10px] text-white">
                  New photos {format(effect.changedOn, "MMM yyyy")}
                </span>
              )}
            </div>
            <div className="grid grid-cols-4 gap-1">
              {DEMO_PHOTOS.map((src, i) => (
                // eslint-disable-next-line @next/next/no-img-element -- static demo asset
                <img
                  key={src}
                  src={src}
                  alt=""
                  className={`aspect-4/5 w-full rounded-md object-cover ${i === 0 ? "ring-primary ring-offset-background ring-[1.5px] ring-offset-2" : ""}`}
                />
              ))}
            </div>
            {effect && (
              <div className="bg-card flex flex-col gap-1.5 rounded-xl border px-2.5 py-2.5">
                <span className="ss-label text-[9px]">
                  Match rate, {effect.windowDays} days either side
                </span>
                <span className="flex items-baseline gap-1.5">
                  <span className="ss-num text-muted-foreground text-[22px]">
                    {pct(effect.before.rate)}
                  </span>
                  <span className="text-muted-foreground text-[13px]">to</span>
                  <span className="ss-num text-primary text-[22px]">
                    {pct(effect.after.rate)}
                  </span>
                </span>
                <span className="text-muted-foreground text-[11px] leading-[15px]">
                  after the photos changed
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
