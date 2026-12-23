"use client";

import { useEffect, useRef, useState } from "react";
import { TinderProfileProvider } from "@/app/app/insights/tinder/[tinderId]/TinderProfileProvider";
import { MasterActivityChart } from "@/app/app/insights/tinder/[tinderId]/_components/charts/MasterActivityChart";
import { TinderInsightsFunnel } from "@/app/app/insights/tinder/[tinderId]/_components/TinderInsightsFunnel";
import { ProfileOverview } from "@/app/app/insights/tinder/[tinderId]/_components/ProfileOverview";
import { MessagesMetaCard } from "@/app/app/insights/tinder/[tinderId]/_components/MessagesMetaCard";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fromDemoJson, type DemoData, type DemoJson } from "@/lib/demo-profile";

/**
 * Loading skeleton that matches the showcase layout
 */
function ShowcaseSkeleton() {
  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Chart skeleton */}
      <Card className="shadow-lg">
        <CardHeader>
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-4 w-full max-w-64" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-[400px] w-full" />
        </CardContent>
      </Card>

      {/* Two column layout skeleton */}
      <div className="grid items-start gap-6 sm:gap-8 lg:grid-cols-2">
        <Card className="shadow-lg">
          <CardHeader>
            <Skeleton className="h-6 w-48" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-[500px] w-full" />
          </CardContent>
        </Card>

        <div className="flex w-full min-w-0 flex-col gap-4 sm:gap-6">
          <Card className="shadow-lg">
            <CardHeader>
              <Skeleton className="h-6 w-32" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-32 w-full" />
            </CardContent>
          </Card>
          <Card className="shadow-lg">
            <CardHeader>
              <Skeleton className="h-6 w-32" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-32 w-full" />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

/**
 * Marketing showcase component that displays demo insights without backend calls
 * Lazy loads data from public folder when component becomes visible
 */
export function InsightsShowcase() {
  return (
    <div className="dark:border-border dark:bg-background dark:[&_[data-slot=card]]:border-border/70 w-full rounded-2xl border border-gray-200 bg-gray-50 p-2 shadow-[0_8px_24px_oklch(0.2_0.02_286/0.08),0_18px_44px_oklch(0.2_0.02_286/0.1)] sm:rounded-3xl sm:p-6 [&_[data-slot=card]]:border-gray-200/70 [&_[data-slot=card]]:shadow-none!">
      <p className="dark:text-muted-foreground mb-3 flex items-center justify-center gap-2 px-2 pt-2 text-center text-[12.5px] font-semibold text-gray-600 sm:pt-0">
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500"
          aria-hidden="true"
        />
        <span>Real data. Explore the demo.</span>
      </p>
      <InsightsShowcaseContent />
    </div>
  );
}

/**
 * Loads the demo profile from /demo-profile.json once the returned ref's
 * element is near the viewport.
 */
export function useDemoProfile() {
  const [demoData, setDemoData] = useState<DemoData | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Intersection Observer to detect when component is in viewport
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setIsVisible(true);
        }
      },
      {
        rootMargin: "200px", // Start loading 200px before it comes into view
      },
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => observer.disconnect();
  }, []);

  // Fetch demo data when component becomes visible
  useEffect(() => {
    if (!isVisible || demoData) return;

    fetch("/demo-profile.json")
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load demo data");
        // Trust boundary: a first-party static asset written by
        // src/scripts/demo/export-demo-profile.ts from toDemoJson.
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion
        return (await res.json()) as DemoJson;
      })
      .then((data) => setDemoData(fromDemoJson(data)))
      .catch((error) => {
        console.error("Failed to load demo data:", error);
      });
  }, [isVisible, demoData]);

  return { demoData, containerRef };
}

function InsightsShowcaseContent() {
  const { demoData, containerRef } = useDemoProfile();

  // Show skeleton while loading
  if (!demoData) {
    return (
      <div ref={containerRef}>
        <ShowcaseSkeleton />
      </div>
    );
  }

  const { profile, events } = demoData;

  return (
    <div ref={containerRef}>
      <TinderProfileProvider
        tinderId={profile.tinderId}
        initialProfile={profile}
        initialUsage={profile.usage}
        initialEvents={events}
        readonly={true}
      >
        <div className="space-y-6 sm:space-y-8">
          {/* Swipe Activity Chart */}
          <MasterActivityChart />

          {/* Funnel + Profile Overview + Messages in 2-column layout */}
          <div className="grid items-start gap-6 sm:gap-8 lg:grid-cols-2">
            <TinderInsightsFunnel />

            {/* Right column: Stacked cards */}
            <div className="flex w-full min-w-0 flex-col gap-4 sm:gap-6">
              <ProfileOverview className="w-full" />
              <MessagesMetaCard />
            </div>
          </div>
        </div>
      </TinderProfileProvider>
    </div>
  );
}
