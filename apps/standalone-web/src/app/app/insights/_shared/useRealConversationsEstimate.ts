"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/components/ui/toast";
import { useDomain } from "@/domain/react";
import type { RealConversationsStatus } from "@/lib/real-conversations/contract";

const POLL_MS = 4000;

/**
 * The owner's "real conversations" estimate: start it, poll while it runs,
 * and refresh the page when it is ready so the funnel picks up the count
 * from profile_meta. Nothing runs until the owner asks.
 */
export function useRealConversationsEstimate({
  provider,
  profileId,
  initialStatus,
}: {
  provider: "TINDER" | "HINGE";
  profileId: string;
  initialStatus: RealConversationsStatus | null;
}) {
  const domain = useDomain();
  const router = useRouter();
  const queryClient = useQueryClient();
  const input = { provider, profileId };
  const statusOptions = domain.realConversations.status.queryOptions({
    input,
  });

  const statusQuery = useQuery({
    ...statusOptions,
    enabled: initialStatus === "PENDING" || initialStatus === "RUNNING",
    refetchOnWindowFocus: false,
    refetchInterval: (query) => {
      const current = query.state.data?.status;
      return current === "PENDING" || current === "RUNNING" ? POLL_MS : false;
    },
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

  return {
    status,
    running: status === "PENDING" || status === "RUNNING" || request.isPending,
    failed: status === "FAILED",
    start: () => request.mutate(input),
  };
}
