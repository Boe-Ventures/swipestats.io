"use client";

import { AppNavBrand, AppNavMenu, appNavGroups } from "@/components/app-nav";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarProvider,
} from "@/components/ui/sidebar";
import { cn } from "@/components/ui/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { useDemoProfile } from "../InsightsShowcase";
import { TinderProfileProvider } from "@/app/app/insights/tinder/[tinderId]/TinderProfileProvider";
import { MasterActivityChart } from "@/app/app/insights/tinder/[tinderId]/_components/charts/MasterActivityChart";
import { InsightsSummary } from "@/app/app/insights/tinder/[tinderId]/_components/InsightsSummary";
import { MessagesMetaCard } from "@/app/app/insights/tinder/[tinderId]/_components/MessagesMetaCard";
import { TinderInsightsFunnel } from "@/app/app/insights/tinder/[tinderId]/_components/TinderInsightsFunnel";
import { ProfileOverview } from "@/app/app/insights/tinder/[tinderId]/_components/ProfileOverview";

/** The app page this window shows. */
const TINDER_PATH = "/app/insights/tinder";

/** The founder's own photos, faces blurred with the same service real uploads use. */
const DEMO_PHOTOS = [
  "/demo/profile-photo-3.jpg",
  "/demo/profile-photo-1.jpg",
  "/demo/profile-photo-2.jpg",
  "/demo/profile-photo-4.jpg",
];

function DemoPhotos() {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="ss-label text-[11px]">Photos</p>
        <p className="ss-mono text-muted-foreground text-[11px]">
          {DEMO_PHOTOS.length}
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
 * The app's sidebar as a picture. `icons` is its collapsed form: the wrapper
 * sets the state the sidebar's own icon styles read, so CSS alone can swap
 * the two by how wide the frame is.
 */
function DemoSidebar({
  icons = false,
  matches,
  className,
}: {
  icons?: boolean;
  matches: number | undefined;
  className: string;
}) {
  return (
    <SidebarProvider
      keyboardShortcut={false}
      className={cn("min-h-0 w-auto flex-none", className)}
      style={{ "--sidebar-width": icons ? "57px" : "232px" }}
    >
      <div className="group flex" data-collapsible={icons ? "icon" : undefined}>
        <Sidebar collapsible="none" className="border-r">
          <SidebarHeader className="px-3 pt-4">
            <AppNavBrand />
          </SidebarHeader>
          <SidebarContent className="px-1">
            <AppNavMenu
              groups={appNavGroups({
                tinder: { href: TINDER_PATH, matches },
                hinge: undefined,
                raya: undefined,
              })}
              pathname={TINDER_PATH}
              inert
            />
          </SidebarContent>
        </Sidebar>
      </div>
    </SidebarProvider>
  );
}

/**
 * The home hero's live demo: the real Tinder insights components in a browser
 * window, filled from the demo profile, its photos in the profile card.
 */
export function HeroDashboard() {
  const { demoData, containerRef } = useDemoProfile();
  const matches = demoData?.profile.profileMeta[0]?.matchesTotal;

  return (
    <div ref={containerRef} className="relative mx-auto max-w-[1216px]">
      <p className="ss-mono text-muted-foreground absolute -top-7 right-6 hidden text-xs italic md:block">
        Live demo profile ↘
      </p>
      <div className="bg-background @container/frame overflow-hidden rounded-2xl border text-left shadow-[0_1px_2px_oklch(0_0_0/0.06),0_24px_64px_-16px_oklch(0_0_0/0.22)]">
        <div className="flex items-center gap-3 border-b px-3.5 py-2.5">
          <span className="flex gap-1.5" aria-hidden>
            <i className="size-2.5 rounded-full bg-[#ff5f57]" />
            <i className="size-2.5 rounded-full bg-[#febc2e]" />
            <i className="size-2.5 rounded-full bg-[#28c840]" />
          </span>
          <span className="ss-mono text-muted-foreground flex-1 text-center text-xs">
            swipestats.io{TINDER_PATH}
          </span>
          <span className="w-12" />
        </div>
        <div className="flex min-h-[640px]">
          <DemoSidebar
            icons
            matches={matches}
            className="hidden @2xl/frame:flex @5xl/frame:hidden"
          />
          <DemoSidebar matches={matches} className="hidden @5xl/frame:flex" />
          <div className="@container/demo min-w-0 flex-1 space-y-4 p-4 sm:p-6">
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
                <div className="grid gap-4 @[680px]/demo:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                  <TinderInsightsFunnel />
                  <div className="flex min-w-0 flex-col gap-4">
                    <ProfileOverview
                      className="w-full self-auto"
                      showStats={false}
                      photos={<DemoPhotos />}
                    />
                    <MessagesMetaCard />
                  </div>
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
