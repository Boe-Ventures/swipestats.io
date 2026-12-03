"use client";

import { useEffect } from "react";
import { useQueryState } from "nuqs";
import { authClient } from "@/server/better-auth/client";
import { useDomain, useDomainClient } from "@/domain/react";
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
  const client = useDomainClient();
  const { data: uploadedProfiles, isLoading: profilesLoading } = useQuery(
    domain.user.getUploadedProfiles.queryOptions({
      input: undefined,
      ...{
        enabled: !!session?.user,
      },
    }),
  );

  // A checkout redirect is not proof that paid access has been activated.
  useEffect(() => {
    if (upgraded !== "true" || !session?.user?.id) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    const confirmAccess = async () => {
      attempts += 1;
      try {
        const status = await client.billing.getStatus();
        if (cancelled) return;
        if (status.hasActiveSubscription) {
          await refetch();
          if (cancelled) return;
          toast.success("Your paid access is ready", {
            description: "Your premium features are now available.",
          });
          void setUpgraded(null);
          return;
        }
      } catch {
        if (cancelled) return;
      }
      if (attempts < 15) {
        timer = setTimeout(() => void confirmAccess(), 2000);
      } else {
        toast.info("Your purchase is still being confirmed", {
          description:
            "Please do not buy again. If access stays Free, contact support with your receipt.",
        });
        void setUpgraded(null);
      }
    };
    void confirmAccess();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [upgraded, session?.user?.id, client, refetch, setUpgraded]);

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
