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

const isActive = (status: RealConversationsStatus | null) =>
  status === "PENDING" || status === "RUNNING";

export type RealConversationsEstimate = {
  running: boolean;
  /** Needs SwipeStats+; `start` then opens the upgrade dialog. */
  locked: boolean;
  /** The last run stopped before it was done. */
  failed: boolean;
  /** Chats read so far, null until the server has counted. */
  read: number | null;
  total: number;
  start: () => void;
};

/**
 * The owner's "real conversations" estimate: start it, follow its progress,
 * and refresh the page when it is ready so the funnel
 * picks up the count from profile_meta. Nothing runs until the owner asks. The
 * run lives on the server, so a reload mid-run picks up where it is.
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
    enabled: (query) => isActive(query.state.data?.status ?? initialStatus),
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

  const refreshed = useRef(false);
  useEffect(() => {
    if (status === "READY" && initialStatus !== "READY" && !refreshed.current) {
      refreshed.current = true;
      router.refresh();
    }
  }, [status, initialStatus, router]);

  // Still running until the refreshed page brings the finished chart.
  const finishing = status === "READY" && initialStatus !== "READY";
  const running = isActive(status) || finishing || request.isPending;
  const total = statusQuery.data?.conversationsWithMessages ?? 0;
  const read = finishing ? total : (statusQuery.data?.read ?? null);

  return {
    running,
    locked,
    failed: status === "FAILED",
    read: read === null ? null : Math.min(read, total),
    total,
    start: () =>
      locked ? openUpgradeModal({ feature: "aiRoast" }) : request.mutate(input),
  };
}
