import { DomainError } from "@/server/domains/error";
import { z } from "zod";
import { geolocation } from "@vercel/functions";
import { headers } from "next/headers";

import { desc, eq, or, sql } from "drizzle-orm";
import {
  userTable,
  tinderProfileTable,
  hingeProfileTable,
  rayaProfileTable,
  originalAnonymizedFileTable,
  attachmentTable,
  mediaTable,
} from "@/server/db/schema";
import { protectedProcedure } from "../procedure";

import {
  isBlurredOnlyUrl,
  listUploadedOriginals,
} from "@/server/services/profile/blurred-photo.service";
import {
  BlobService,
  isTrustedVercelBlobUrl,
} from "@/server/services/blob.service";
import { getContinentFromCountry } from "@/lib/utils/continent";
import { withTransaction } from "@/server/db";
import { purgeTinderSwipeRankUserInTx } from "@/server/services/swipe-rank/lifecycle.service";
import { updateUserLocation } from "@/server/services/user/location.service";
import { invalidatePublicSwipeRankCache } from "@/server/services/swipe-rank/public-cache";
import { requestAmplitudeUserDeletion } from "@/server/clients/amplitude.server";

export const userRouter = {
  // Get current user profile
  me: protectedProcedure.handler(({ context: ctx }) => {
    return ctx.db.query.userTable.findFirst({
      where: eq(userTable.id, ctx.session.user.id),
    });
  }),

  // Detect location from Vercel IP headers and save to user profile
  detectLocation: protectedProcedure.handler(async ({ context: ctx }) => {
    const headersList = await headers();
    const request = new Request("http://localhost", { headers: headersList });
    const geo = geolocation(request);

    const country = geo?.country;
    if (!country) {
      return {
        detected: false as const,
        message:
          "Location detection is unavailable here. Enter your location manually; your saved location has not changed.",
      };
    }

    const city = geo?.city || undefined;
    const region = geo?.countryRegion || undefined;
    const timeZone = headersList.get("x-vercel-ip-timezone") || undefined;
    const continent = getContinentFromCountry(country) || undefined;

    await updateUserLocation({
      userId: ctx.session.user.id,
      city,
      country,
      region,
      timeZone,
      continent,
    });

    return { detected: true as const };
  }),

  // Update profile (name, displayUsername)
  updateProfile: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(100).optional(),
        displayUsername: z.string().min(1).max(100).optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const [updatedUser] = await ctx.db
        .update(userTable)
        .set(input)
        .where(eq(userTable.id, ctx.session.user.id))
        .returning();

      if (!updatedUser) {
        throw new DomainError({
          code: "NOT_FOUND",
          message: "User not found",
        });
      }

      return updatedUser;
    }),

  // Update dating apps activity
  updateDatingApps: protectedProcedure
    .input(
      z.object({
        activeOnTinder: z.boolean().optional(),
        activeOnHinge: z.boolean().optional(),
        activeOnBumble: z.boolean().optional(),
        activeOnHappn: z.boolean().optional(),
        activeOnOther: z.boolean().optional(),
        otherDatingApps: z.array(z.string()).optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const [updatedUser] = await ctx.db
        .update(userTable)
        .set(input)
        .where(eq(userTable.id, ctx.session.user.id))
        .returning();

      if (!updatedUser) {
        throw new DomainError({
          code: "NOT_FOUND",
          message: "User not found",
        });
      }

      return updatedUser;
    }),

  // Update self-assessment (hotness/happiness)
  updateSelfAssessment: protectedProcedure
    .input(
      z.object({
        currentHotness: z.number().min(1).max(10).optional(),
        currentHappiness: z.number().min(1).max(10).optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const [updatedUser] = await ctx.db
        .update(userTable)
        .set(input)
        .where(eq(userTable.id, ctx.session.user.id))
        .returning();

      if (!updatedUser) {
        throw new DomainError({
          code: "NOT_FOUND",
          message: "User not found",
        });
      }

      return updatedUser;
    }),

  // Update location (timezone, city, country, region)
  updateLocation: protectedProcedure
    .input(
      z.object({
        timeZone: z.string().min(1).max(100).optional(),
        city: z.string().min(1).max(100).optional(),
        country: z.string().length(2).optional(), // ISO-2 only
        region: z.string().min(1).max(100).optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      // Auto-derive continent from country
      const continent = input.country
        ? getContinentFromCountry(input.country)
        : undefined;

      const updatedUser = await updateUserLocation({
        userId: ctx.session.user.id,
        ...input,
        continent,
      });

      return updatedUser;
    }),

  // Delete user account
  delete: protectedProcedure.handler(async ({ context: ctx }) => {
    const userId = ctx.session.user.id;

    // Get user info before deletion
    const userToDelete = await ctx.db.query.userTable.findFirst({
      where: eq(userTable.id, userId),
    });

    if (!userToDelete) {
      throw new DomainError({
        code: "NOT_FOUND",
        message: "User not found",
      });
    }

    // Resolve every user-owned blob before deleting the rows that reference it.
    const [allFiles, attachments, uploadedOriginals, blurredPhotos] =
      await Promise.all([
        ctx.db.query.originalAnonymizedFileTable.findMany({
          where: eq(originalAnonymizedFileTable.userId, userId),
          columns: { blobUrl: true },
        }),
        ctx.db.query.attachmentTable.findMany({
          where: eq(attachmentTable.uploadedBy, userId),
          columns: { url: true },
        }),
        listUploadedOriginals(userId),
        // Blurred copies and originals we stored for the user's profiles.
        ctx.db
          .select({
            url: mediaTable.url,
            copyUrl: mediaTable.swipeRankAnonymizedUrl,
            originalUrl: mediaTable.privateOriginalUrl,
          })
          .from(mediaTable)
          .leftJoin(
            tinderProfileTable,
            eq(tinderProfileTable.tinderId, mediaTable.tinderProfileId),
          )
          .leftJoin(
            hingeProfileTable,
            eq(hingeProfileTable.hingeId, mediaTable.hingeProfileId),
          )
          .leftJoin(
            rayaProfileTable,
            eq(rayaProfileTable.rayaId, mediaTable.rayaProfileId),
          )
          .where(
            or(
              eq(tinderProfileTable.userId, userId),
              eq(hingeProfileTable.userId, userId),
              eq(rayaProfileTable.userId, userId),
            ),
          ),
      ]);

    // Delete all user's blobs from Vercel storage
    const blobUrls = [
      ...new Set([
        ...uploadedOriginals,
        ...allFiles
          .map((file) => file.blobUrl)
          .filter((url): url is string => url !== null),
        ...blurredPhotos
          .flatMap((photo) => [
            photo.copyUrl,
            photo.originalUrl,
            // Saved without its original: the photo itself is our file.
            isBlurredOnlyUrl(photo.url) ? photo.url : null,
          ])
          .filter((url): url is string => url !== null),
        // A photo that still has the dating app's own link is not our file.
        ...attachments
          .map((attachment) => attachment.url)
          .filter(isTrustedVercelBlobUrl),
      ]),
    ];
    if (blobUrls.length > 0) {
      console.log(`🗑️ Deleting ${blobUrls.length} blob(s) for user ${userId}`);
      const result = await BlobService.deleteBulk(blobUrls);
      if (result.failed.length > 0) {
        console.error(
          `Failed to delete ${result.failed.length} blob(s) for user ${userId}`,
        );
        throw new DomainError({
          code: "INTERNAL_SERVER_ERROR",
          message: "We could not remove all uploaded files. Please try again.",
        });
      }
    }

    // Require Amplitude to accept the erasure request before local deletion so
    // a provider failure can be retried without losing the user identifier.
    try {
      await requestAmplitudeUserDeletion(userId);
    } catch (error) {
      console.error(`Failed to queue Amplitude deletion for user ${userId}`);
      throw new DomainError({
        code: "INTERNAL_SERVER_ERROR",
        message: "We could not queue analytics deletion. Please try again.",
        cause: error,
      });
    }

    // Purge the Tinder analytical registry before the user cascade removes the
    // provider source. This removes live facts and the person's frozen entry
    // rows, and rolls back with account deletion if either step fails.
    await withTransaction(async (tx) => {
      await purgeTinderSwipeRankUserInTx(tx, userId);
      await tx.delete(userTable).where(eq(userTable.id, userId));
    });
    invalidatePublicSwipeRankCache();

    return { success: true, deletedUserId: userId };
  }),

  // Get user's uploaded profiles (Tinder and Hinge)
  getUploadedProfiles: protectedProcedure.handler(async ({ context: ctx }) => {
    const userId = ctx.session.user.id;

    // Fetch all supported uploaded profile types
    const [tinderProfiles, hingeProfiles, rayaProfiles] = await Promise.all([
      ctx.db.query.tinderProfileTable.findMany({
        where: eq(tinderProfileTable.userId, userId),
        columns: {
          tinderId: true,
          createdAt: true,
          updatedAt: true,
          ageAtUpload: true,
          gender: true,
          city: true,
          country: true,
          firstDayOnApp: true,
          lastDayOnApp: true,
          daysInProfilePeriod: true,
        },
        with: {
          profileMeta: {
            columns: {
              matchesTotal: true,
              swipeLikesTotal: true,
              swipePassesTotal: true,
              messagesSentTotal: true,
              messagesReceivedTotal: true,
              matchRate: true,
              conversationsWithMessages: true,
            },
            limit: 1,
            orderBy: (profileMeta) => [desc(profileMeta.to)],
          },
        },
        orderBy: [desc(tinderProfileTable.updatedAt)],
      }),
      ctx.db.query.hingeProfileTable.findMany({
        where: eq(hingeProfileTable.userId, userId),
        columns: {
          hingeId: true,
          createdAt: true,
          updatedAt: true,
          ageAtUpload: true,
          gender: true,
          country: true,
          createDate: true,
        },
        extras: {
          // Null without a CSV, which profile meta leaves out. As on the Hinge
          // page, the CSV counts for its own days and the JSON for the rest.
          mergedMessagesSent: sql<number | null>`CASE
            WHEN ${hingeProfileTable.csvActivity} IS NOT NULL THEN (
              WITH csv AS (
                SELECT
                  count(*) FILTER (
                    WHERE event->>'kind' IN ('MESSAGE_SENT', 'VOICE_NOTE_SENT')
                  ) AS sent,
                  min(left(event->>'timestamp', 10)) AS first_day,
                  max(left(event->>'timestamp', 10)) AS last_day
                FROM jsonb_array_elements(
                  ${hingeProfileTable.csvActivity}->'events'
                ) AS event
              )
              SELECT csv.sent + (
                SELECT count(*)
                FROM message AS sent_message
                JOIN match AS source_match
                  ON source_match.id = sent_message.match_id
                WHERE source_match.hinge_profile_id = ${hingeProfileTable.hingeId}
                  AND source_match.hinge_conversation_id IS NULL
                  AND (
                    csv.first_day IS NULL
                    OR to_char(sent_message.sent_date, 'YYYY-MM-DD')
                      NOT BETWEEN csv.first_day AND csv.last_day
                  )
              )
              FROM csv
            )::int
          END`.as("merged_messages_sent"),
        },
        with: {
          profileMeta: {
            columns: {
              from: true,
              to: true,
              matchesTotal: true,
              swipeLikesTotal: true,
              swipePassesTotal: true,
              messagesSentTotal: true,
              messagesReceivedTotal: true,
            },
            limit: 1,
            orderBy: (profileMeta) => [desc(profileMeta.to)],
          },
        },
        orderBy: [desc(hingeProfileTable.updatedAt)],
      }),
      ctx.db.query.rayaProfileTable.findMany({
        where: eq(rayaProfileTable.userId, userId),
        columns: {
          rayaId: true,
          birthDate: true,
          createdAt: true,
          updatedAt: true,
          ageAtUpload: true,
          gender: true,
          residenceLocation: true,
          firstDayOnApp: true,
          lastDayOnApp: true,
          daysInProfilePeriod: true,
        },
        with: {
          usage: {
            columns: {
              dateStampRaw: true,
              swipeLikes: true,
              swipePasses: true,
              matches: true,
              messagesSent: true,
            },
          },
        },
        orderBy: [desc(rayaProfileTable.updatedAt)],
      }),
    ]);

    return {
      tinder: tinderProfiles.map((profile) => ({
        ...profile,
        type: "tinder" as const,
        stats: profile.profileMeta?.[0] ?? null,
      })),
      hinge: hingeProfiles.map(({ mergedMessagesSent, ...profile }) => {
        const meta = profile.profileMeta?.[0] ?? null;
        if (mergedMessagesSent === null)
          return { ...profile, type: "hinge" as const, stats: meta };
        // A CSV records messages but no matches, so with nothing from the JSON
        // export the match total is unknown rather than zero.
        const hasJson = !!meta?.matchesTotal || !!meta?.messagesSentTotal;
        return {
          ...profile,
          type: "hinge" as const,
          stats: {
            matchesTotal: hasJson ? meta.matchesTotal : null,
            messagesSentTotal: mergedMessagesSent,
          },
        };
      }),
      raya: rayaProfiles.map((profile) => {
        const stats = profile.usage.reduce(
          (total, day) => ({
            matchesTotal: total.matchesTotal + day.matches,
            swipeLikesTotal: total.swipeLikesTotal + day.swipeLikes,
            swipePassesTotal: total.swipePassesTotal + day.swipePasses,
            messagesSentTotal: total.messagesSentTotal + day.messagesSent,
          }),
          {
            matchesTotal: 0,
            swipeLikesTotal: 0,
            swipePassesTotal: 0,
            messagesSentTotal: 0,
          },
        );

        return {
          ...profile,
          type: "raya" as const,
          stats: {
            ...stats,
            matchRate:
              stats.swipeLikesTotal > 0
                ? stats.matchesTotal / stats.swipeLikesTotal
                : 0,
          },
        };
      }),
    };
  }),
};
