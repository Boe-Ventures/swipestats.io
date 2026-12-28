"use client";
import { useQuery } from "@tanstack/react-query";
import { LoveStoriesWorkspace } from "@/app/experiments/love-stories/workspace/workspace";
import { domain } from "@/domain/react";
import { authClient } from "@/server/better-auth/client";
import {
  LoveStoriesUnavailable,
  LoveStoriesWaitlist,
} from "./LoveStoriesWaitlist";

/** Anyone who already saved something keeps their journal; others can wait. */
export function LoveStoriesClient() {
  const session = authClient.useSession();
  const signedIn = Boolean(session.data?.user);
  const overview = useQuery({
    ...domain.loveStories.overview.queryOptions(),
    enabled: signedIn,
  });
  if (session.isPending || (signedIn && overview.isPending))
    return (
      <div
        role="status"
        aria-label="Loading Love Stories"
        className="bg-muted h-[520px] animate-pulse rounded-[18px]"
      />
    );
  if (overview.isError)
    return <LoveStoriesUnavailable onRetry={() => void overview.refetch()} />;
  const saved = overview.data;
  if (
    saved &&
    (saved.people > 0 ||
      saved.entries.total > 0 ||
      saved.selfProfileVersion !== null)
  )
    return <LoveStoriesWorkspace embedded />;
  return <LoveStoriesWaitlist />;
}
