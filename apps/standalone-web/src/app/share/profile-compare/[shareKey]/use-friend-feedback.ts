"use client";

import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/components/ui/toast";
import { useDomain, type RouterOutputs } from "@/domain/react";
import type { PhotoCrop } from "@/lib/photo-crop";
import type {
  PhotoVerdictRating,
  PhotoVerdictSuggestion,
} from "@/server/db/schema";
import { authClient } from "@/server/better-auth/client";
import {
  getProviderConfig,
  type ProviderConfig,
} from "@/app/app/profile-compare/[id]/provider-config";

export type Comparison = RouterOutputs["profileCompare"]["getPublic"];
export type Verdict = RouterOutputs["profileCompare"]["getMyVerdicts"][number];

export interface SharePhoto {
  contentId: string;
  attachmentId: string;
  url: string;
  crop: PhotoCrop | null;
  /** False when an earlier version already showed this photo. */
  isNew: boolean;
}

export interface ShareVersion {
  id: string;
  name: string;
  config: ProviderConfig;
  photos: SharePhoto[];
  column: Comparison["columns"][number];
}

/** The versions a friend can see, with each library photo marked new once. */
export function buildVersions(comparison: Comparison): ShareVersion[] {
  const seen = new Set<string>();
  return comparison.columns
    .map((column) => {
      const config = getProviderConfig(column.dataProvider);
      const photos = column.content.flatMap((item) => {
        if (item.type !== "photo" || !item.attachmentId || !item.attachment)
          return [];
        const isNew = !seen.has(item.attachmentId);
        seen.add(item.attachmentId);
        return [
          {
            contentId: item.id,
            attachmentId: item.attachmentId,
            url: item.attachment.url,
            crop: item.crop ?? null,
            isNew,
          },
        ];
      });
      return {
        id: column.id,
        name: column.title || config.name,
        config,
        photos,
        column,
      };
    })
    .filter((version) => version.photos.length > 0);
}

/** Friends need a session to save anything; make a guest one on first use. */
export async function ensureGuest() {
  const { data } = await authClient.getSession();
  if (data?.user) return;
  const result = await authClient.signIn.anonymous({
    fetchOptions: { headers: { "X-Anonymous-Source": "comparison_view" } },
  });
  if (result.error) throw new Error(result.error.message);
}

export interface VerdictPatch {
  rating?: PhotoVerdictRating | null;
  suggestion?: PhotoVerdictSuggestion | null;
  crop?: PhotoCrop | null;
  position?: number | null;
}

export function useFriendFeedback(shareKey: string, comparisonId: string) {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const verdictsQuery = domain.profileCompare.getMyVerdicts.queryOptions({
    input: { shareKey },
  });
  const feedQuery = domain.profileCompare.getFeedback.queryOptions({
    input: { comparisonId },
  });
  const { data: verdicts = [] } = useQuery(verdictsQuery);

  const byPhoto = useMemo(
    () => new Map(verdicts.map((v) => [v.attachmentId, v])),
    [verdicts],
  );

  const setVerdict = useMutation({
    mutationFn: async (input: VerdictPatch & { attachmentId: string }) => {
      await ensureGuest();
      return domain.profileCompare.setVerdict.call({ shareKey, ...input });
    },
    onMutate: (input) => {
      // Show the rating at once; the server answer replaces it.
      queryClient.setQueryData(
        verdictsQuery.queryKey,
        (old: Verdict[] = []) => {
          const current = old.find(
            (v) => v.attachmentId === input.attachmentId,
          );
          const next = {
            ...(current ?? blankVerdict(input.attachmentId)),
            ...input,
          };
          return current
            ? old.map((v) => (v === current ? next : v))
            : [...old, next];
        },
      );
    },
    onError: (error) => {
      toast.error(error.message || "Couldn't save that.");
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: verdictsQuery.queryKey }),
  });

  const comment = useMutation({
    mutationFn: async (
      input: { body: string } & (
        | { contentId: string }
        | { columnId: string }
        | { comparisonId: string }
      ),
    ) => {
      await ensureGuest();
      return domain.profileCompare.createFeedback.call(input);
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: feedQuery.queryKey }),
    onError: (error) => {
      toast.error(error.message || "Couldn't send the comment.");
    },
  });

  return { verdicts, byPhoto, setVerdict, comment };
}

function blankVerdict(attachmentId: string): Verdict {
  const now = new Date();
  return {
    id: `pending-${attachmentId}`,
    comparisonId: "",
    attachmentId,
    authorId: "",
    rating: null,
    suggestion: null,
    crop: null,
    position: null,
    createdAt: now,
    updatedAt: now,
  };
}
