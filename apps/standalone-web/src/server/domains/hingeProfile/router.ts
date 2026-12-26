import { after } from "next/server";
import {
  uploadLocation,
  captureUploadLocation,
} from "@/server/services/user/location.service";
import { getHingeComparisonProfile } from "@/server/services/hinge/hinge-comparison.service";
import { summarizeHingeCsvActivity } from "@/lib/hinge/csv-activity";
import { buildHingeInsightsSeries } from "@/lib/hinge/daily-usage";
import { DomainError } from "@/server/domains/error";
import { z } from "zod";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { hingeProfileTable, matchTable } from "@/server/db/schema";
import { publicProcedure } from "../procedure";

import {
  createHingeProfile,
  updateHingeProfile,
  getHingeProfileWithUser,
} from "@/server/services/hinge/hinge.service";
import { additiveUpdateHingeProfile } from "@/server/services/hinge/hinge-additive.service";
import { processUploadedPhotos } from "@/server/services/photo-review/photo-review.service";
import { trackServerEvent } from "@/server/services/analytics.service";
import { captureException } from "@/server/clients/posthog.client";
import { fetchVerifiedHingeBlob } from "@/server/services/hinge/hinge-blob.service";
import { summarizeUploadError } from "@/server/services/upload-error.service";
import { isKnownHingeAccount } from "@/lib/hinge/account-period";
import { parseHingeTimestampToDate } from "@/lib/hinge/timestamp";
import { resolveHingeUploadTarget } from "@/server/services/hinge/hinge-upload-target";
import {
  cleanupCommittedTransientUpload,
  registerTransientUploadForProcessing,
  type TransientUploadBinding,
} from "@/server/services/transient-upload.service";

async function prepareHingeTransientUpload(params: {
  uploadId: string;
  blobUrl: string;
  hingeId: string;
  userId: string;
  sessionId: string;
}) {
  const binding: TransientUploadBinding = {
    id: params.uploadId,
    userId: params.userId,
    sessionId: params.sessionId,
    dataProvider: "HINGE",
    profileId: params.hingeId,
    blobUrl: params.blobUrl,
  };
  const lease = await registerTransientUploadForProcessing(binding);
  if (lease.status === "COMMITTED" || lease.status === "CLEANED") {
    await cleanupCommittedTransientUpload(lease.id);
    const profile = lease.resultProfileId
      ? await getHingeProfileWithUser(lease.resultProfileId)
      : null;
    if (profile?.userId !== params.userId) {
      throw new Error(
        "Committed temporary upload has no owned result profile.",
      );
    }
    const { user: _user, ...committedProfile } = profile;
    return { binding, committedProfile };
  }
  return { binding, committedProfile: null };
}

export const hingeProfileRouter = {
  getComparison: publicProcedure
    .input(
      z.object({
        hingeIds: z
          .array(z.string().regex(/^[a-f0-9]{64}$/))
          .min(1)
          .max(4),
      }),
    )
    .handler(async ({ input }) => {
      const ids = [...new Set(input.hingeIds)];
      const results = await Promise.all(ids.map(getHingeComparisonProfile));
      return {
        profiles: results.filter((profile) => profile !== null),
        missingIds: ids.filter((_, index) => results[index] === null),
      };
    }),
  // Get profile by hingeId (basic profile only)
  get: publicProcedure
    .input(
      z.object({
        hingeId: z.string().min(1),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const profile = await ctx.db.query.hingeProfileTable.findFirst({
        where: eq(hingeProfileTable.hingeId, input.hingeId),
        columns: { hingeId: true },
      });
      return profile ?? null;
    }),

  // Get profile with stats for insights page
  getWithStats: publicProcedure
    .input(
      z.object({
        hingeId: z.string().min(1),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const profile = await ctx.db.query.hingeProfileTable.findFirst({
        where: eq(hingeProfileTable.hingeId, input.hingeId),
        columns: {
          hingeId: true,
          gender: true,
          ageAtUpload: true,
          selfieVerified: true,
          csvActivity: true,
          country: true,
        },
        with: {
          matches: {
            // CSV conversations have no match event; legacy match views
            // must not count them (docs/ops/hinge-csv-exports.md).
            where: (matches) => isNull(matches.hingeConversationId),
            columns: {
              id: true,
              matchedAt: true,
              likedAt: true,
            },
            with: {
              messages: { columns: { sentDate: true } },
            },
            orderBy: (matches, { desc }) => [desc(matches.matchedAt)],
          },
          interactions: {
            columns: {
              type: true,
              timestamp: true,
              matchId: true,
              threadOrigin: true,
              threadState: true,
            },
            orderBy: (interactions, { desc }) => [desc(interactions.timestamp)],
          },
          profileMeta: true,
        },
      });

      if (!profile) {
        throw new DomainError({
          code: "NOT_FOUND",
          message: "Profile not found",
        });
      }

      const { csvActivity, ...publicProfile } = profile;
      return {
        ...publicProfile,
        dates: await ctx.db.$count(
          matchTable,
          and(
            eq(matchTable.hingeProfileId, input.hingeId),
            inArray(matchTable.outcome, ["MET", "DATED"]),
          ),
        ),
        csvSummary: csvActivity ? summarizeHingeCsvActivity(csvActivity) : null,
        insights: buildHingeInsightsSeries({
          matches: profile.matches,
          interactions: profile.interactions,
          csvActivity: csvActivity ?? null,
        }),
      };
    }),

  // What the upload page needs to know about the saved profile
  getUploadContext: publicProcedure
    .input(
      z.object({
        hingeId: z.string().optional(), // The hingeId from dropped file (if available)
        signupTime: z.string().optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      // A timestamp-derived export ID is not a global ownership identifier.
      // Do not look up or expose another session's profile here.
      if (!ctx.session?.user?.id) {
        return { userProfile: null, scenario: "new_user" as const };
      }

      // Get user's existing profile (1:1 so at most one)
      const userProfile = await ctx.db.query.hingeProfileTable.findFirst({
        where: eq(hingeProfileTable.userId, ctx.session.user.id),
        columns: {
          hingeId: true,
          createDate: true,
          firstAccountCreateDate: true,
        },
      });
      const sameAccount =
        userProfile &&
        (input.signupTime
          ? isKnownHingeAccount(
              userProfile,
              parseHingeTimestampToDate(input.signupTime),
            )
          : input.hingeId === userProfile.hingeId);
      return {
        userProfile,
        scenario:
          !userProfile || !input.hingeId
            ? ("new_profile" as const)
            : sameAccount
              ? ("same_hingeId" as const)
              : ("different_hingeId" as const),
      };
    }),

  /**
   * Saves an upload. A person has one Hinge profile, and its ID never changes:
   * the first file creates it and later files add to it, also when they come
   * from another Hinge account of theirs.
   */
  saveProfile: publicProcedure
    .input(
      z.object({
        hingeId: z.string().min(1),
        uploadId: z.string().uuid(),
        blobUrl: z.string().url(),
        timezone: z.string().optional(),
        country: z.string().optional(),
        consentPhotos: z.boolean().optional(),
        consentBlurred: z.boolean().optional(),
        consentWork: z.boolean().optional(),
        /** The person says the file's other account is theirs too. */
        otherAccountIsMine: z.boolean().optional(),
        /** Replace what is saved with only this file. */
        startOver: z.boolean().optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      // Require authenticated session (anonymous or real user)
      if (!ctx.session?.user?.id) {
        throw new DomainError({
          code: "UNAUTHORIZED",
          message: "Session required. Please sign in to upload your profile.",
        });
      }
      const userId = ctx.session.user.id;
      const detectedLocation = uploadLocation(ctx.headers, input);

      try {
        const preparedUpload = await prepareHingeTransientUpload({
          uploadId: input.uploadId,
          blobUrl: input.blobUrl,
          hingeId: input.hingeId,
          userId,
          sessionId: ctx.session.session.id,
        });
        if (preparedUpload.committedProfile) {
          await captureUploadLocation(
            userId,
            detectedLocation,
            preparedUpload.committedProfile,
          );
          return { hingeId: preparedUpload.committedProfile.hingeId };
        }

        // Verify the transport ID against the export before choosing a stored
        // profile ID. Only the authenticated user's profile is a candidate.
        const verifiedJson = await fetchVerifiedHingeBlob(
          input.blobUrl,
          input.hingeId,
        );
        const saved = await ctx.db.query.hingeProfileTable.findFirst({
          where: eq(hingeProfileTable.userId, userId),
          columns: {
            hingeId: true,
            userId: true,
            createDate: true,
            firstAccountCreateDate: true,
          },
        });
        const target = await resolveHingeUploadTarget({
          userId,
          signupTime: verifiedJson.User.account.signup_time,
          existingProfile: saved,
        });
        // Hinge exports no birth date to compare, so the person has to say it.
        if (
          saved &&
          !isKnownHingeAccount(
            saved,
            parseHingeTimestampToDate(verifiedJson.User.account.signup_time),
          ) &&
          !input.otherAccountIsMine &&
          !input.startOver
        ) {
          throw new DomainError({
            code: "CONFLICT",
            message:
              "This file is from another Hinge account. Confirm that it's yours too, then try again.",
          });
        }
        const uploadParams = {
          hingeId: saved?.hingeId ?? target.hingeId,
          blobUrl: input.blobUrl,
          userId,
          timezone: detectedLocation.timeZone ?? undefined,
          country: detectedLocation.country ?? undefined,
          consentPhotos: input.consentPhotos ?? true,
          consentBlurred: input.consentBlurred,
          consentWork: input.consentWork ?? true,
          transientUpload: preparedUpload.binding,
          verifiedJson,
        };
        const result = !saved
          ? await createHingeProfile(uploadParams)
          : input.startOver
            ? await updateHingeProfile(uploadParams)
            : await additiveUpdateHingeProfile(uploadParams);

        // Skip the event when the same export was re-uploaded (nothing new
        // merged in) - otherwise it reads as a noisy "0 new" update.
        if (!result.isNoOp) {
          trackServerEvent(
            userId,
            saved ? "hinge_profile_updated" : "hinge_profile_created",
            {
              hingeId: result.profile.hingeId,
              matchCount: result.metrics.matchCount,
              messageCount: result.metrics.messageCount,
              photoCount: result.metrics.photoCount,
              promptCount: result.metrics.promptCount,
              interactionCount: result.metrics.interactionCount,
              hasPhotos: result.metrics.hasPhotos,
              processingTimeMs: result.metrics.processingTimeMs,
              jsonSizeMB: result.metrics.jsonSizeMB,
              consentPhotos: input.consentPhotos ?? true,
              consentWork: input.consentWork ?? true,
            },
          );
        }

        after(() => processUploadedPhotos("hinge", result.profile.hingeId));
        await captureUploadLocation(userId, detectedLocation, result.profile);
        return { hingeId: result.profile.hingeId };
      } catch (error) {
        if (error instanceof Error) {
          await captureException(error, userId);
        }
        trackServerEvent(userId, "hinge_profile_upload_failed", {
          hingeId: input.hingeId,
          ...summarizeUploadError(error),
        });
        throw error;
      }
    }),
};
