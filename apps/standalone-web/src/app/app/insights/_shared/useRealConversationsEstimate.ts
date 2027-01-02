"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/components/ui/toast";
import { useUpgrade } from "@/contexts/UpgradeContext";
import { useDomain } from "@/domain/react";
import { useSubscription } from "@/hooks/useSubscription";
import type { RealConversationsStatus } from "@/lib/real-conversations/contract";

const POLL_MS = 4000;

export type RealConversationsEstimate = {
  provider: "TINDER" | "HINGE";
  profileId: string;
  running: boolean;
  /** Needs SwipeStats+; `start` then opens the upgrade dialog. */
  locked: boolean;
  /** The last run stopped before it was done. */
  failed: boolean;
  /** Has SwipeStats+, so a finished estimate can be run again. */
  canRunAgain: boolean;
  start: () => void;
};

/**
 * The owner's "real conversations" estimate: start it, wait for it, and reload
 * the profile when it is ready so the funnel picks up the count from
 * profile_meta. Nothing runs until the owner asks. The run lives on the
 * server, so it survives a reload.
 */
export function useRealConversationsEstimate({
  provider,
  profileId,
  initialStatus,
}: {
  provider: "TINDER" | "HINGE";
  profileId: string;
  initialStatus: RealConversationsStatus | null;
}): RealConversationsEstimate {
  const domain = useDomain();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isSubscribed, isLoading: planLoading } = useSubscription();
  const { openUpgradeModal } = useUpgrade();
  const locked = !planLoading && !isSubscribed;
  const input = { provider, profileId };
  const statusOptions = domain.realConversations.status.queryOptions({
    input,
  });

  const statusQuery = useQuery({
    ...statusOptions,
    // On for a run found on load and for one started here, or it never polls.
    enabled: (query) =>
      (query.state.data?.status ?? initialStatus) === "RUNNING",
    refetchOnWindowFocus: false,
    refetchInterval: POLL_MS,
  });

  const request = useMutation(
    domain.realConversations.request.mutationOptions({
      onSuccess: (state) => {
        queryClient.setQueryData(statusOptions.queryKey, state);
        void statusQuery.refetch();
      },
      onError: (error) => {
        toast.error(error.message || "Could not start the estimate");
      },
    }),
  );

  const status = statusQuery.data?.status ?? initialStatus;

  // Every run that ends reloads the profile, a second one as well.
  const ranHere = useRef(false);
  useEffect(() => {
    if (status === "RUNNING") {
      ranHere.current = true;
    } else if (ranHere.current) {
      ranHere.current = false;
      // The run also finds plans, for the funnel and the chats to mark.
      for (const queryKey of [
        domain.realConversations.summary.key(),
        domain.customData.get.key(),
        domain.match.listChats.key(),
      ])
        void queryClient.invalidateQueries({ queryKey });
      // The Tinder page gets its profile from the server, Hinge from a query.
      if (provider === "TINDER") router.refresh();
      else
        void queryClient.invalidateQueries({
          queryKey: domain.hingeProfile.getWithStats.key(),
        });
    }
  }, [status, provider, router, queryClient, domain]);

  // Still running until the reloaded profile brings the finished chart.
  const finishing = status === "READY" && initialStatus !== "READY";
  const running = status === "RUNNING" || finishing || request.isPending;

  return {
    provider,
    profileId,
    running,
    locked,
    failed: status === "FAILED",
    canRunAgain: isSubscribed,
    start: () =>
      locked ? openUpgradeModal({ feature: "aiRoast" }) : request.mutate(input),
  };
}
