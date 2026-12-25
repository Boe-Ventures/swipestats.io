import { profileTool } from "../profile-tool";
import { DomainError } from "@/server/domains/error";
import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";

import { aiProcedure } from "../procedure";
import { attachmentTable } from "@/server/db/schema";
import { withAiBudget } from "@/server/services/ai-usage.service";
import { analyzePhoto } from "@/server/services/photo-analysis.service";
import {
  METADATA_ANALYSIS_KEY,
  PHOTO_ANALYSIS_VERSION,
  type PhotoAnalysis,
} from "@/lib/photo-analysis";

export const photoAnalysisRouter = {
  /**
   * Analyze (or re-analyze, with an optional steer) a single gallery photo and
   * persist the result onto the attachment's metadata. Gated behind PLUS/ELITE
   * - same `aiRoast` entitlement as the roast. The caller fans these out one per
   * photo, so each call stays small and independently retryable.
   */
  analyze: aiProcedure
    .meta(
      profileTool({
        name: "analyzeProfilePhoto",
        access: "edit",
        description:
          "Send one owned gallery photo for AI analysis and save the result on the attachment, replacing prior analysis. Requires AI access.",
        openWorld: true,
      }),
    )
    .input(
      z.object({
        attachmentId: z.string(),
        steer: z.string().max(500).optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const userId = ctx.session.user.id;

      const attachment = await ctx.db.query.attachmentTable.findFirst({
        where: and(
          eq(attachmentTable.id, input.attachmentId),
          eq(attachmentTable.resourceType, "user_photo"),
          isNull(attachmentTable.deletedAt),
        ),
      });
      if (attachment?.uploadedBy !== userId) {
        throw new DomainError({
          code: "NOT_FOUND",
          message: "Photo not found",
        });
      }
      if (!attachment.mimeType.startsWith("image/")) {
        throw new DomainError({
          code: "BAD_REQUEST",
          message: "Only images can be analyzed",
        });
      }

      const result = await withAiBudget(ctx.user, "photo_analysis", (onUsage) =>
        analyzePhoto({ url: attachment.url, steer: input.steer, onUsage }),
      );

      const analysis: PhotoAnalysis = {
        ...result,
        version: PHOTO_ANALYSIS_VERSION,
        analyzedAt: new Date().toISOString(),
        steer: input.steer?.trim() || undefined,
      };

      // Merge into existing metadata so we don't clobber blobPathname etc.
      const existingMetadata = attachment.metadata ?? {};

      await ctx.db
        .update(attachmentTable)
        .set({
          metadata: { ...existingMetadata, [METADATA_ANALYSIS_KEY]: analysis },
        })
        .where(eq(attachmentTable.id, attachment.id));

      return analysis;
    }),
};
