import { after } from "next/server";
import { DomainError } from "@/server/domains/error";
import { z } from "zod";

import { asc, eq } from "drizzle-orm";
import {
  tinderProfileTable,
  mediaTable,
  tinderUsageTable,
} from "@/server/db/schema";
import { protectedProcedure, publicProcedure } from "../procedure";

import {
  createTinderProfile,
  getTinderProfile,
  replaceTinderProfileRevision,
} from "@/server/services/profile/profile.service";
import {
  storeBlurredPhoto,
  storeOriginalPhoto,
} from "@/server/services/profile/blurred-photo.service";
import { processUploadedPhotos } from "@/server/services/photo-review/photo-review.service";
import { resolveTinderUploadTarget } from "@/server/services/profile/tinder-upload-target";
import { additiveUpdateProfile } from "@/server/services/profile/additive.service";
import { trackServerEvent } from "@/server/services/analytics.service";
import { captureException } from "@/server/clients/posthog.client";
import { summarizeUploadError } from "@/server/services/upload-error.service";
import {
  uploadLocation,
  captureUploadLocation,
} from "@/server/services/user/location.service";
import {
  loadVerifiedAnonymizedTinderData,
  tinderBirthDatesMatch,
  tinderCreateDatesMatch,
} from "@/server/services/profile/validation.service";
import {
  registerTransientUploadForProcessing,
  type TransientUploadBinding,
} from "@/server/services/transient-upload.service";

async function prepareTinderTransientUpload(params: {
  uploadId: string;
  blobUrl: string;
  tinderId: string;
  userId: string;
  sessionId: string;
}): Promise<{
  binding: TransientUploadBinding;
  committedProfile?: NonNullable<Awaited<ReturnType<typeof getTinderProfile>>>;
}> {
  const binding: TransientUploadBinding = {
    id: params.uploadId,
    userId: params.userId,
    sessionId: params.sessionId,
    dataProvider: "TINDER",
    profileId: params.tinderId,
    blobUrl: params.blobUrl,
  };
  const lease = await registerTransientUploadForProcessing(binding);
  if (lease.status === "COMMITTED" || lease.status === "CLEANED") {
    const profile = lease.resultProfileId
      ? await getTinderProfile(lease.resultProfileId)
      : null;
    if (profile?.userId !== params.userId) {
      throw new Error(
        "Committed temporary upload has no owned result profile.",
      );
    }
    return { binding, committedProfile: profile };
  }
  return { binding };
}

export const profileRouter = {
  // Get profile by tinderId (basic profile only)
  get: publicProcedure
    .input(
      z.object({
        tinderId: z.string().min(1),
      }),
    )
    .handler(async ({ context: _ctx, input }) => {
      const profile = await getTinderProfile(input.tinderId);
      if (!profile) return null;

      // This route is public for legacy upload/directory callers. Return only
      // the coarse presentation fields: exact birth/create dates and ownership
      // identifiers must never be disclosed by this endpoint.
      return {
        tinderId: profile.tinderId,
        computed: profile.computed,
        ageAtUpload: profile.ageAtUpload,
        ageAtLastUsage: profile.ageAtLastUsage,
        gender: profile.gender,
        city: profile.city,
        country: profile.country,
        region: profile.region,
        interestedIn: profile.interestedIn,
        firstDayOnApp: profile.firstDayOnApp,
        lastDayOnApp: profile.lastDayOnApp,
        daysInProfilePeriod: profile.daysInProfilePeriod,
      };
    }),

  // Get multiple profiles with usage data for comparison
  getWithUsage: publicProcedure
    .input(
      z.object({
        tinderIds: z.array(z.string().min(1)).max(4),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const profiles = await ctx.db.query.tinderProfileTable.findMany({
        where: (table, { inArray }) => inArray(table.tinderId, input.tinderIds),
        columns: {
          tinderId: true,
        },
        with: {
          usage: {
            // The day the age goes up is the birthday.
            columns: { userAgeThisDay: false },
            orderBy: (usage, { asc }) => [asc(usage.dateStamp)],
          },
          profileMeta: true,
        },
      });

      // Sort profiles to match input order (main profile first)
      const sortedProfiles = input.tinderIds
        .map((id) => profiles.find((p) => p.tinderId === id))
        .filter((p) => p !== undefined);

      return sortedProfiles;
    }),

  // Get media/photos for a profile
  getMedia: publicProcedure
    .input(
      z.object({
        tinderId: z.string().min(1),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const [owner, media] = await Promise.all([
        ctx.db.query.tinderProfileTable.findFirst({
          where: eq(tinderProfileTable.tinderId, input.tinderId),
          columns: { userId: true },
        }),
        ctx.db.query.mediaTable.findMany({
          where: eq(mediaTable.tinderProfileId, input.tinderId),
          orderBy: [asc(mediaTable.position)],
          columns: {
            id: true,
            type: true,
            url: true,
            prompt: true,
            caption: true,
            swipeRankAnonymizedUrl: true,
            swipeRankImageReviewStatus: true,
            privateOriginalUrl: true,
          },
          limit: 6,
        }),
      ]);
      const isOwner =
        !!ctx.session?.user.id && owner?.userId === ctx.session.user.id;
      // Public route. Visitors get only the face-blurred copy, once review
      // approved it; the original URL goes to the profile's owner alone.
      // Review fields stay private.
      return media.flatMap((m) => {
        const blurredUrl =
          m.swipeRankImageReviewStatus === "APPROVED"
            ? m.swipeRankAnonymizedUrl
            : null;
        const original = m.privateOriginalUrl
          ? `/api/media/${m.id}/original`
          : m.url;
        const url = isOwner ? original : null;
        if (!url && !blurredUrl) return [];
        return [
          {
            id: m.id,
            type: m.type,
            url,
            prompt: m.prompt,
            caption: m.caption,
            blurredUrl,
          },
        ];
      });
    }),

  // Get usage data for a profile (public - for client-side fetch, compare, directory)
  getUsage: publicProcedure
    .input(
      z.object({
        tinderId: z.string().min(1),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      return ctx.db.query.tinderUsageTable.findMany({
        where: eq(tinderUsageTable.tinderProfileId, input.tinderId),
        // The day the age goes up is the birthday.
        columns: { userAgeThisDay: false },
        orderBy: (usage, { asc }) => [asc(usage.dateStamp)],
      });
    }),

  /** Stores one photo the uploader's browser face-blurred, before the upload. */
  storeBlurredPhoto: protectedProcedure
    // About 10 MB of JPEG once decoded.
    .input(z.object({ jpegBase64: z.string().min(1).max(14_000_000) }))
    .handler(({ context: ctx, input }) =>
      storeBlurredPhoto(ctx.session.user.id, input.jpegBase64),
    ),

  /** Stores one original the export has only as a file, before the upload. */
  storeOriginalPhoto: protectedProcedure
    .input(z.object({ imageBase64: z.string().min(1).max(14_000_000) }))
    .handler(({ context: ctx, input }) =>
      storeOriginalPhoto(ctx.session.user.id, input.imageBase64),
    ),

  // Context is advisory. Mutations verify the export before resolving ownership.
  getUploadContext: publicProcedure
    .input(
      z.object({
        tinderId: z.string().optional(),
        birthDate: z.string().optional(),
        createDate: z.string().optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      // Export fingerprints are not possession secrets. Never look up another
      // session's profile or block an independent import using those fields.
      if (!ctx.session?.user?.id) {
        return {
          userProfile: null,
          scenario: "new_user" as const,
          identityMismatch: false,
        };
      }
      const userProfile = await ctx.db.query.tinderProfileTable.findFirst({
        where: eq(tinderProfileTable.userId, ctx.session.user.id),
        columns: {
          tinderId: true,
          createdAt: true,
          firstDayOnApp: true,
          lastDayOnApp: true,
          birthDate: true,
          createDate: true,
        },
      });
      const sameAccount =
        !!userProfile &&
        (input.birthDate && input.createDate
          ? tinderBirthDatesMatch(userProfile.birthDate, input.birthDate) &&
            tinderCreateDatesMatch(userProfile.createDate, input.createDate)
          : input.tinderId === userProfile.tinderId);
      const scenario =
        !userProfile || !input.tinderId
          ? ("new_profile" as const)
          : sameAccount
            ? ("same_tinderId" as const)
            : ("different_tinderId" as const);
      return {
        userProfile,
        scenario,
        identityMismatch:
          !!userProfile &&
          !!input.birthDate &&
          !tinderBirthDatesMatch(userProfile.birthDate, input.birthDate),
      };
    }),

  /**
   * Saves an upload. A person has one Tinder profile, and its ID never
   * changes: the first file creates it and later files add to it, also when
   * they come from another Tinder account of theirs.
   */
  saveProfile: publicProcedure
    .input(
      z.object({
        tinderId: z.string().min(1),
        uploadId: z.string().uuid(),
        blobUrl: z.string().url(),
        timezone: z.string().optional(),
        country: z.string().optional(),
        consentPhotos: z.boolean().optional(),
        consentBlurred: z.boolean().optional(),
        consentWork: z.boolean().optional(),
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
        const preparedUpload = await prepareTinderTransientUpload({
          uploadId: input.uploadId,
          blobUrl: input.blobUrl,
          tinderId: input.tinderId,
          userId,
          sessionId: ctx.session.session.id,
        });
        if (preparedUpload.committedProfile) {
          await captureUploadLocation(
            userId,
            detectedLocation,
            preparedUpload.committedProfile,
          );
          return { tinderId: preparedUpload.committedProfile.tinderId };
        }

        const saved = await ctx.db.query.tinderProfileTable.findFirst({
          where: eq(tinderProfileTable.userId, userId),
          columns: { tinderId: true, birthDate: true },
        });
        const verifiedTinderJson = await loadVerifiedAnonymizedTinderData(
          input.blobUrl,
          input.tinderId,
          {
            photos: input.consentPhotos ?? true,
            work: input.consentWork ?? true,
          },
        );
        const { birth_date: birthDate, create_date: createDate } =
          verifiedTinderJson.User;
        if (
          saved &&
          !input.startOver &&
          !tinderBirthDatesMatch(saved.birthDate, birthDate)
        ) {
          throw new DomainError({
            code: "BAD_REQUEST",
            message:
              "This export has a different birth date from your saved Tinder profile, so it can't be added to it.",
          });
        }

        const uploadParams = {
          verifiedTinderId: input.tinderId,
          verifiedTinderJson,
          blobUrl: input.blobUrl,
          userId,
          timezone: detectedLocation.timeZone ?? undefined,
          country: detectedLocation.country ?? undefined,
          consentPhotos: input.consentPhotos,
          consentBlurred: input.consentBlurred,
          consentWork: input.consentWork,
          transientUpload: preparedUpload.binding,
        };
        const create = async () => {
          // Legacy IDs identify a candidate guest. A complete validated export
          // is required, and registered ownership is never transferred here.
          const candidate =
            ctx.session?.user.isAnonymous === false
              ? await ctx.db.query.tinderProfileTable.findFirst({
                  where: eq(tinderProfileTable.tinderId, input.tinderId),
                  with: { user: true },
                })
              : null;
          if (candidate?.userId && candidate.user?.isAnonymous === true) {
            return replaceTinderProfileRevision({
              ...uploadParams,
              tinderId: input.tinderId,
              reclaimFromGuestId: candidate.userId,
            });
          }
          const target = await resolveTinderUploadTarget({
            userId,
            birthDate,
            createDate,
          });
          return createTinderProfile({
            ...uploadParams,
            tinderId: target.tinderId,
          });
        };
        const result = !saved
          ? await create()
          : input.startOver
            ? await replaceTinderProfileRevision({
                ...uploadParams,
                tinderId: saved.tinderId,
                startOver: true,
              })
            : await additiveUpdateProfile({
                ...uploadParams,
                tinderId: saved.tinderId,
              });

        if (!result.isNoOp) {
          trackServerEvent(
            userId,
            saved ? "tinder_profile_updated" : "tinder_profile_created",
            {
              tinderId: result.profile.tinderId,
              matchCount: result.metrics.matchCount,
              messageCount: result.metrics.messageCount,
              photoCount: result.metrics.photoCount,
              usageDays: result.metrics.usageDays,
              hasPhotos: result.metrics.hasPhotos,
              processingTimeMs: result.metrics.processingTimeMs,
              jsonSizeMB: result.metrics.jsonSizeMB,
              consentPhotos: input.consentPhotos ?? true,
              consentWork: input.consentWork ?? true,
            },
          );
        }

        after(() => processUploadedPhotos("tinder", result.profile.tinderId));
        await captureUploadLocation(userId, detectedLocation, result.profile);
        return { tinderId: result.profile.tinderId };
      } catch (error) {
        if (error instanceof Error) {
          await captureException(error, userId);
        }
        trackServerEvent(userId, "tinder_profile_upload_failed", {
          tinderId: input.tinderId,
          ...summarizeUploadError(error),
        });
        throw error;
      }
    }),
};
