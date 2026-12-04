"use client";

import { useEffect } from "react";
import { useQueryState } from "nuqs";
import { authClient } from "@/server/better-auth/client";
import { useDomain } from "@/domain/react";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { DashboardHero } from "./DashboardHero";
import { ProfileCompareSection } from "./ProfileCompareSection";
import { useSubscription } from "@/hooks/useSubscription";

export function DashboardClient() {
  const { data: session } = authClient.useSession();
  const [upgraded, setUpgraded] = useQueryState("upgraded");
  const { refetch } = useSubscription();
  const domain = useDomain();
  const { data: uploadedProfiles, isLoading: profilesLoading } = useQuery(
    domain.user.getUploadedProfiles.queryOptions({
      input: undefined,
      ...{
        enabled: !!session?.user,
      },
    }),
  );

  // Handle upgrade success redirect from LemonSqueezy
  useEffect(() => {
    if (upgraded === "true") {
      // Refresh access after returning from checkout.
      void refetch();

      // A checkout return does not guarantee activation has finished.
      toast.info("Thanks for your purchase", {
        description:
          "Access may take a moment to activate. If it stays Free, contact support instead of buying again.",
      });

      // Clean URL (nuqs handles this gracefully)
      void setUpgraded(null);
    }
  }, [upgraded, refetch, setUpgraded]);

  return (
    <div className="space-y-12">
      {/* Hero Section */}
      {profilesLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-12 w-96" />
          <Skeleton className="h-6 w-64" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : (
        <DashboardHero
          tinderProfiles={uploadedProfiles?.tinder ?? []}
          hingeProfiles={uploadedProfiles?.hinge ?? []}
          rayaProfiles={uploadedProfiles?.raya ?? []}
        />
      )}

      {/* Profile Comparisons Section */}
      <ProfileCompareSection />
    </div>
  );
}
