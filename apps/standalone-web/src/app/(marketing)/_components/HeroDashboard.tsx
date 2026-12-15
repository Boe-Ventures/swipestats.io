"use client";

import {
  ChartColumn,
  Heart,
  LayoutDashboard,
  MessageSquare,
  Users,
} from "lucide-react";

import { SwipeStatsMark } from "@/components/ui/SwipeStatsMark";
import { Skeleton } from "@/components/ui/skeleton";
import { useDemoProfile } from "../InsightsShowcase";
import { TinderProfileProvider } from "../insights/tinder/[tinderId]/TinderProfileProvider";
import { MasterActivityChart } from "../insights/tinder/[tinderId]/_components/charts/MasterActivityChart";
import {
  InsightsSummary,
  MatchStallCard,
} from "../insights/tinder/[tinderId]/_components/InsightsSummary";
import { ProfileOverview } from "../insights/tinder/[tinderId]/_components/ProfileOverview";

/** The founder's own photos, faces blurred with the same service real uploads use. */
const DEMO_PHOTOS = [
  "/demo/profile-photo-3.jpg",
  "/demo/profile-photo-1.jpg",
  "/demo/profile-photo-2.jpg",
  "/demo/profile-photo-4.jpg",
];

const NAV = [
  { label: "Dashboard", icon: LayoutDashboard, current: true },
  { label: "Insights", icon: ChartColumn },
  { label: "Messages", icon: MessageSquare },
  { label: "Profile Compare", icon: Users },
  { label: "Love Stories", icon: Heart },
];

function DemoPhotos() {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="ss-label text-[11px]">Photos</p>
        <p className="ss-mono text-muted-foreground text-[11px]">
          {DEMO_PHOTOS.length} · faces blurred
        </p>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {DEMO_PHOTOS.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- static demo asset
          <img
            key={src}
            src={src}
            alt={`Demo photo ${i + 1}, face blurred`}
            className={`aspect-4/5 w-full rounded-lg object-cover ${i === 0 ? "ring-primary ring-offset-card ring-2 ring-offset-2" : ""}`}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * The home hero's live demo: the real dashboard components in a browser
 * window, filled from the demo profile, its photos in the profile card.
 */
export function HeroDashboard() {
  const { demoData, containerRef } = useDemoProfile();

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
              <SwipeStatsMark tile className="size-6" />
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
                  <ProfileOverview
                    className="w-full"
                    showStats={false}
                    photos={<DemoPhotos />}
                  />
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
    </div>
  );
}
