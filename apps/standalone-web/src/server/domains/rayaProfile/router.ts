import { after } from "next/server";
import { z } from "zod";

import { DomainError } from "@/server/domains/error";

import { publicProcedure } from "@/server/domains/procedure";
import { processUploadedPhotos } from "@/server/services/photo-review/photo-review.service";
import {
  captureUploadLocation,
  uploadLocation,
} from "@/server/services/user/location.service";
import {
  getRayaProfile,
  getRayaProfileForUser,
  saveRayaProfile,
} from "@/server/services/raya/raya.service";

export const rayaProfileRouter = {
  saveProfile: publicProcedure
    .input(
      z.object({
        rayaId: z.string().length(64),
        blobUrl: z.url(),
        timezone: z.string().optional(),
        country: z.string().optional(),
        consentPhotos: z.boolean().optional(),
        consentBlurred: z.boolean().optional(),
        consentWork: z.boolean().optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const userId = ctx.session?.user?.id;
      if (!userId) {
        throw new DomainError({
          code: "UNAUTHORIZED",
          message: "Session required. Please sign in to upload your profile.",
        });
      }

      const [targetProfile, userProfile] = await Promise.all([
        getRayaProfile(input.rayaId),
        getRayaProfileForUser(userId),
      ]);

      if (targetProfile?.userId && targetProfile.userId !== userId) {
        throw new DomainError({
          code: "FORBIDDEN",
          message: "This Raya profile belongs to another account.",
        });
      }

      if (userProfile && userProfile.rayaId !== input.rayaId) {
        throw new DomainError({
          code: "CONFLICT",
          message:
            "Your account already has a different Raya profile. Contact support before replacing it.",
        });
      }

      const result = await saveRayaProfile({
        ...input,
        userId,
      });
      after(() => processUploadedPhotos("raya", result.profile.rayaId));
      await captureUploadLocation(
        userId,
        uploadLocation(ctx.headers, input),
        {},
      );

      return {
        rayaId: result.profile.rayaId,
        created: result.created,
        metrics: result.metrics,
      };
    }),
};
