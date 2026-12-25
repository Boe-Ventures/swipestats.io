"use client";

import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { Tone } from "@/components/roast/tones.client";
import { useUpgrade } from "@/contexts/UpgradeContext";
import { useDomain } from "@/domain/react";
import { useSubscription } from "@/hooks/useSubscription";
import { useTinderProfile } from "../TinderProfileProvider";

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL ?? "https://swipestats.io";

/** The owner's saved stats roast, and everything they can do with it. */
export function useStatsRoast() {
  const { tinderId, isOwner, isAnonymous } = useTinderProfile();
  const { isSubscribed, isLoading: planLoading } = useSubscription();
  const { openUpgradeModal } = useUpgrade();
  const queryClient = useQueryClient();
  const domain = useDomain();

  const saved = domain.roast.getByProfile.queryOptions({
    input: { tinderProfileId: tinderId },
    ...{ refetchOnWindowFocus: false, enabled: isOwner && !isAnonymous },
  });
  const query = useQuery(saved);

  const generate = useMutation(
    domain.roast.generate.mutationOptions({
      onSuccess: (roast) => queryClient.setQueryData(saved.queryKey, roast),
      onError: (error) =>
        toast.error(
          error instanceof ORPCError && error.code === "TOO_MANY_REQUESTS"
            ? error.message
            : "Could not write your roast. Try again.",
        ),
    }),
  );
  const makePublic = useMutation(domain.roast.makePublic.mutationOptions());

  const roast = query.data ?? null;
  const upgrade = () => openUpgradeModal({ feature: "aiRoast" });

  /** The public link. Sharing is what makes a roast public. */
  const publicUrl = async (current: NonNullable<typeof roast>) => {
    if (!current.isPublic) {
      await makePublic.mutateAsync({ roastId: current.id });
      queryClient.setQueryData(saved.queryKey, {
        ...current,
        isPublic: true,
      });
    }
    return `${BASE_URL}/share/stats-roast/${current.shareKey}`;
  };

  const shareOnX = async () => {
    if (!roast) return;
    // Opened before the request, or browsers block it as a pop-up.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    try {
      const url = await publicUrl(roast);
      const text = `"${roast.headline}"\n\nMy dating app roast:`;
      const intent = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
      if (tab) tab.location.href = intent;
      else window.location.href = intent;
    } catch {
      tab?.close();
      toast.error("Could not share your roast. Try again.");
    }
  };

  const copyLink = async () => {
    if (!roast) return false;
    try {
      const url = await publicUrl(roast);
      await navigator.clipboard.writeText(url);
      return true;
    } catch {
      toast.error("Could not copy the link. Try again.");
      return false;
    }
  };

  /** The phone's own share sheet, or X where there is none. */
  const share = async () => {
    const hasSheet =
      typeof navigator.share === "function" &&
      window.matchMedia("(pointer: coarse)").matches;
    if (!hasSheet || !roast) return shareOnX();
    try {
      const url = await publicUrl(roast);
      await navigator.share({
        title: "My dating app roast",
        text: `"${roast.headline}"`,
        url,
      });
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) {
        toast.error("Could not share your roast. Try again.");
      }
    }
  };

  return {
    roast,
    loading: query.isLoading,
    locked: !planLoading && !isSubscribed,
    writing: generate.isPending,
    writingTone: generate.isPending ? generate.variables.tone : undefined,
    sharing: makePublic.isPending,
    write: (tone: Tone) => {
      if (planLoading || generate.isPending) return;
      if (!isSubscribed) return upgrade();
      generate.mutate({ tinderProfileId: tinderId, tone, regenerate: true });
    },
    upgrade,
    share,
    shareOnX,
    copyLink,
  };
}

export type StatsRoast = ReturnType<typeof useStatsRoast>;
