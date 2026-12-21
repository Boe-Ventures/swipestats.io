"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessagesSquare } from "lucide-react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useDomain } from "@/domain/react";
import type { RealConversationsStatus } from "@/lib/real-conversations/contract";
import { cn } from "@/components/ui/lib/utils";
import { Spinner } from "@/components/ui/spinner";

type Props = {
  provider: "TINDER" | "HINGE";
  profileId: string;
  status: RealConversationsStatus | null;
  conversationsWithMessages: number;
  className?: string;
};

const POLL_MS = 4000;

/**
 * Owner-only prompt to run the AI "real conversations" estimate. Nothing runs
 * until the owner asks. When the estimate is ready the page refreshes so the
 * funnel and stats pick up the new count from profile_meta.
 */
export function RealConversationsPrompt({
  provider,
  profileId,
  status: initialStatus,
  conversationsWithMessages,
  className,
}: Props) {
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

  if (conversationsWithMessages === 0 || status === "READY") return null;

  const running =
    status === "PENDING" || status === "RUNNING" || request.isPending;

  return (
    <div
      className={cn(
        "border-primary/30 bg-primary/5 rounded-lg border p-4",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <MessagesSquare className="text-primary mt-0.5 h-5 w-5 shrink-0" />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-sm font-semibold">
            Which chats were real conversations?
          </p>
          {running ? (
            <p className="text-muted-foreground text-sm">
              Estimating from your messages. Large exports can take a few
              minutes, and you can leave this page in the meantime.
            </p>
          ) : (
            <>
              <p className="text-muted-foreground text-sm">
                Your export only includes the messages you sent, so it cannot
                show who replied. AI can read your side of each chat and
                estimate which of your{" "}
                {conversationsWithMessages.toLocaleString()} chats went both
                ways.
              </p>
              <p className="text-muted-foreground text-xs">
                Only your own messages are read, with names, phone numbers,
                emails and social handles removed first. You see an approximate
                count, never a verdict on a single person.
              </p>
              {status === "FAILED" && (
                <p className="text-destructive text-xs">
                  The last estimate did not finish. You can try again.
                </p>
              )}
            </>
          )}
          <Button
            size="sm"
            onClick={() => request.mutate(input)}
            disabled={running}
            className="mt-1"
          >
            {running && <Spinner className="mr-2 h-4 w-4" />}
            {running
              ? "Estimating"
              : status === "FAILED"
                ? "Try again"
                : "Estimate real conversations"}
          </Button>
        </div>
      </div>
    </div>
  );
}
