"use client";

import { useEffect } from "react";
import { useQueryState } from "nuqs";
import { useQuery } from "@tanstack/react-query";
import { Upload } from "lucide-react";

import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useDomain } from "@/domain/react";
import { useSubscription } from "@/hooks/useSubscription";
import { authClient } from "@/server/better-auth/client";

import { DashboardApps, kickerClass, uploadedSummary } from "./DashboardApps";
import {
  AskCard,
  ContinueCard,
  GetYourData,
  PlusCard,
  WhileYouWait,
} from "./DashboardCards";

export function DashboardClient() {
  const { data: session } = authClient.useSession();
  const [upgraded, setUpgraded] = useQueryState("upgraded");
  const { refetch, effectiveTier, isLoading: planLoading } = useSubscription();
  const domain = useDomain();
  const { data: profiles, isLoading } = useQuery(
    domain.user.getUploadedProfiles.queryOptions({
      input: undefined,
      enabled: !!session?.user,
    }),
  );

  // Returning from LemonSqueezy checkout.
  useEffect(() => {
    if (upgraded === "true") {
      void refetch();
      // A checkout return does not guarantee activation has finished.
      toast.info("Thanks for your purchase", {
        description:
          "Access may take a moment to activate. If it stays Free, contact support instead of buying again.",
      });
      void setUpgraded(null);
    }
  }, [upgraded, refetch, setUpgraded]);

  if (isLoading || !profiles) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-80" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const free = !planLoading && effectiveTier === "FREE";
  const summary = uploadedSummary(profiles);

  return (
    <div className="@container flex flex-col gap-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className={kickerClass}>Dashboard</p>
          <h1 className="text-foreground mt-1.5 text-[clamp(30px,4vw,44px)] leading-[1.03] font-bold tracking-[-0.035em]">
            Your dating data
          </h1>
          <p className="text-muted-foreground mt-1.5 text-[15px]">
            {summary ??
              "Nothing uploaded yet. Request your data first. It arrives by email."}
          </p>
        </div>
        <ButtonLink href="/upload" size="sm">
          <Upload className="size-4" />
          Upload data
        </ButtonLink>
      </header>

      {summary ? (
        <div className="grid items-start gap-6 @[880px]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-7">
            <DashboardApps profiles={profiles} />
            <ContinueCard />
          </div>
          <div className="flex min-w-0 flex-col gap-5 @[880px]:pt-10">
            <AskCard free={free} />
            {free ? <PlusCard /> : null}
          </div>
        </div>
      ) : (
        <>
          <GetYourData />
          <WhileYouWait />
        </>
      )}
    </div>
  );
}
