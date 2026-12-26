import { after } from "next/server";
import { z } from "zod";

import { DomainError } from "@/server/domains/error";

import { publicProcedure } from "@/server/domains/procedure";
import { processUploadedPhotos } from "@/server/services/photo-review/photo-review.service";
import {
  captureUploadLocation,
  uploadLocation,
} from "@/server/services/user/location.service";
import { saveRayaProfile } from "@/server/services/raya/raya.service";

export const rayaProfileRouter = {
  /**
   * Saves an upload. A person has one Raya profile, and its ID never changes:
   * the first file creates it and later files add to it.
   */
  saveProfile: publicProcedure
    .input(
      z.object({
        blobUrl: z.url(),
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
      const userId = ctx.session?.user?.id;
      if (!userId) {
        throw new DomainError({
          code: "UNAUTHORIZED",
          message: "Session required. Please sign in to upload your profile.",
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
