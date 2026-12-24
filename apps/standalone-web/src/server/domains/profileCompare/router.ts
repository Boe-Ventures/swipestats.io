import { profileTool } from "../profile-tool";
import { photoCropSchema } from "@/lib/photo-crop";
import { DomainError } from "@/server/domains/error";
import { and, isNull, eq } from "drizzle-orm";
import { z } from "zod";

import {
  protectedProcedure,
  publicProcedure,
} from "@/server/domains/procedure";
import { columnProfileFieldsSchema } from "@/lib/profile-compare/profile-fields.schemas";
import {
  getRayaProfileSource,
  registerRayaPhotos,
} from "@/server/services/raya/profile-source";
import { rayaPhotoUrls } from "@/lib/profile-compare/raya-photos";
import { MAX_PROFILE_PHOTOS } from "@/lib/profile-compare/profile-fields";
import {
  attachmentTable,
  dataProviderEnum,
  photoVerdictSuggestions,
  userTable,
} from "@/server/db/schema";
import { PhotoVerdictService } from "@/server/services/photo-verdict.service";
import { ProfileComparisonService } from "@/server/services/profile-comparison.service";
import { trackServerEvent } from "@/server/services/analytics.service";

export const profileCompareRouter = {
  getRayaSource: protectedProcedure
    .meta(
      profileTool({
        name: "getRayaProfileSource",
        access: "read",
        description:
          "Read only profile fields and ordered photo links retained in your Raya upload. Null if no upload exists. Does not read activity or messages.",
      }),
    )
    .handler(({ context }) => getRayaProfileSource(context.session.user.id)),

  registerRayaPhotos: protectedProcedure
    .meta(
      profileTool({
        name: "registerRayaPhotos",
        access: "write",
        idempotent: true,
        description:
          "Add Raya photo links from your export or saved source to your gallery. Returns attachment IDs in first-seen order without changing a column. Only include photos approved for saving.",
      }),
    )
    .input(z.object({ urls: rayaPhotoUrls }))
    .handler(({ context, input }) =>
      registerRayaPhotos(context.session.user.id, input.urls),
    ),

  listPhotos: protectedProcedure
    .meta(
      profileTool({
        name: "listProfilePhotos",
        access: "read",
        description:
          "List your gallery images by attachment ID, newest first. Use these IDs to add photos to a column or analyze a photo.",
      }),
    )
    .input(
      z.object({
        limit: z.number().int().min(1).max(100).default(30),
        offset: z.number().int().nonnegative().default(0),
      }),
    )
    .handler(({ context, input }) =>
      context.db.query.attachmentTable.findMany({
        where: and(
          eq(attachmentTable.uploadedBy, context.session.user.id),
          eq(attachmentTable.resourceType, "user_photo"),
          isNull(attachmentTable.deletedAt),
        ),
        columns: { id: true, url: true, mimeType: true, createdAt: true },
        orderBy: (t, { desc }) => [desc(t.createdAt), desc(t.id)],
        ...input,
      }),
    ),

  // List user's comparisons
  list: protectedProcedure
    .meta(
      profileTool({
        name: "listProfileComparisons",
        access: "read",
        description:
          "List your comparisons. Check isPublic before editing an existing comparison.",
      }),
    )
    .handler(async ({ context: ctx }) => {
      return ProfileComparisonService.list(ctx.session.user.id);
    }),

  // Which profiles each gallery photo is in
  photoUses: protectedProcedure.handler(({ context: ctx }) =>
    ProfileComparisonService.listPhotoUses(ctx.session.user.id),
  ),

  // Get single comparison with full data
  get: protectedProcedure
    .meta(
      profileTool({
        name: "getProfileComparison",
        access: "read",
        description:
          "Read one owned comparison with ordered columns, profile fields, photo attachments and prompt content. Pass columnId to read one column only. Use content IDs for edits and ordering.",
      }),
    )
    .input(z.object({ id: z.string(), columnId: z.string().optional() }))
    .handler(async ({ context: ctx, input }) => {
      const comparison = await ProfileComparisonService.get(
        input.id,
        ctx.session.user.id,
      );
      if (!input.columnId) return comparison;
      return {
        ...comparison,
        columns: comparison.columns.filter((c) => c.id === input.columnId),
      };
    }),

  // Get public comparison (no auth required)
  getPublic: publicProcedure
    .input(z.object({ shareKey: z.string() }))
    .handler(async ({ input }) => {
      return ProfileComparisonService.getPublic(input.shareKey);
    }),

  // Create new comparison
  create: protectedProcedure
    .meta(
      profileTool({
        name: "createProfileComparison",
        access: "write",
        description:
          "Create a private comparison. Pass columns: [] for an empty comparison or supply exact profiles without automatic prefill. Returns a comparison ID. Read it back for column IDs.",
      }),
    )
    .input(
      z.object({
        name: z.string().optional(),
        profileName: z.string().optional(),
        age: z.number().optional(),
        columns: z.array(
          z.object({
            dataProvider: z.enum(dataProviderEnum.enumValues),
            bio: z.string().optional(),
            title: z.string().optional(),
            photoAttachmentIds: z
              .array(z.string())
              .max(MAX_PROFILE_PHOTOS)
              .optional(),
            fields: columnProfileFieldsSchema.optional(),
          }),
        ),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const comparison = await ProfileComparisonService.create({
        userId: ctx.session.user.id,
        ...input,
      });

      trackServerEvent(
        ctx.session.user.id,
        "comparison_created",
        {
          comparisonId: comparison.id,
          columnCount: input.columns.length,
          hasCustomPhotos: input.columns.some(
            (c) => (c.photoAttachmentIds?.length ?? 0) > 0,
          ),
        },
        { consent: ctx.analyticsConsent },
      );

      return comparison;
    }),

  // Seed a NEW comparison from the user's already-uploaded Tinder photos
  createFromTinderMedia: protectedProcedure
    .input(
      z.object({
        tinderId: z.string().min(1),
        name: z.string().optional(),
        dataProvider: z.enum(dataProviderEnum.enumValues).optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.createFromTinderMedia({
        userId: ctx.session.user.id,
        ...input,
      });
    }),

  // Start the first comparison: one column per app, filled from uploads
  startFromApps: protectedProcedure
    .input(
      z.object({
        apps: z.array(z.enum(dataProviderEnum.enumValues)).min(1).max(6),
        name: z.string().optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.startFromApps({
        userId: ctx.session.user.id,
        apps: [...new Set(input.apps)],
        name: input.name,
      });
    }),

  // The public demo shown on an empty Profile Compare page
  getDemo: publicProcedure.handler(async () => {
    return ProfileComparisonService.getDemo();
  }),

  // Import the user's uploaded Tinder photos into their shared photo library
  // (library only - does not auto-fill comparison columns)
  importTinderMediaToLibrary: protectedProcedure
    .input(z.object({ tinderId: z.string().min(1) }))
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.importTinderMediaToLibrary({
        userId: ctx.session.user.id,
        tinderId: input.tinderId,
      });
    }),

  // Update comparison metadata
  update: protectedProcedure
    .input(
      // null clears a field; undefined leaves it unchanged.
      z.object({
        id: z.string(),
        name: z.string().nullable().optional(),
        profileName: z.string().nullable().optional(),
        age: z.number().nullable().optional(),
        isPublic: z.boolean().optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const comparison = await ProfileComparisonService.update({
        ...input,
        userId: ctx.session.user.id,
      });

      // Fire when the comparison is set public (the share moment).
      if (input.isPublic === true && comparison.shareKey) {
        trackServerEvent(
          ctx.session.user.id,
          "comparison_shared",
          {
            comparisonId: comparison.id,
            shareKey: comparison.shareKey,
          },
          { consent: ctx.analyticsConsent },
        );
      }

      return comparison;
    }),

  // Delete comparison
  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.delete(input.id, ctx.session.user.id);
    }),

  // Add a new column to a comparison
  addColumn: protectedProcedure
    .meta(
      profileTool({
        name: "addProfileColumn",
        access: "write",
        description:
          "Append one editable app profile. Set prefill to false for a blank profile, or true to reuse saved Raya fields and photos in a private comparison. Returns the new column.",
      }),
    )
    .input(
      z.object({
        comparisonId: z.string(),
        prefill: z.boolean().optional(),
        dataProvider: z.enum(dataProviderEnum.enumValues),
        bio: z.string().optional(),
        title: z.string().optional(),
        photoAttachmentIds: z
          .array(z.string())
          .max(MAX_PROFILE_PHOTOS)
          .optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.addColumn({
        ...input,
        userId: ctx.session.user.id,
      });
    }),

  // Update a column
  updateColumn: protectedProcedure
    .meta(
      profileTool({
        name: "updateProfileColumn",
        access: "edit",
        description:
          "Patch one profile. Omitted fields stay unchanged. Use null for nullable fields, empty text for a blank bio. Leave applyFieldsToAll off unless explicitly editing every column. providerDetails replaces all app-specific details.",
      }),
    )
    .input(
      z.object({
        columnId: z.string(),
        bio: z.string().optional(),
        title: z.string().optional(),
        order: z.number().optional(),
        completed: z.boolean().optional(),
        fields: columnProfileFieldsSchema.optional(),
        applyFieldsToAll: z.boolean().optional(),
        // Validated against the column's own app in the service.
        providerDetails: z.unknown().optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.updateColumn({
        ...input,
        userId: ctx.session.user.id,
      });
    }),

  // Reorder columns within a comparison
  reorderColumns: protectedProcedure
    .meta(
      profileTool({
        name: "reorderProfileColumns",
        access: "edit",
        description:
          "Set column order in a comparison with the complete list of column IDs and zero-based positions.",
      }),
    )
    .input(
      z.object({
        comparisonId: z.string(),
        columnOrders: z.array(
          z.object({
            id: z.string(),
            order: z.number(),
          }),
        ),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.reorderColumns({
        ...input,
        userId: ctx.session.user.id,
      });
    }),

  // Remove a column (cascades to its content + feedback)
  removeColumn: protectedProcedure
    .input(z.object({ columnId: z.string() }))
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.removeColumn({
        columnId: input.columnId,
        userId: ctx.session.user.id,
      });
    }),

  // Duplicate a column + its content (fork to tweak & compare side by side)
  duplicateColumn: protectedProcedure
    .meta(
      profileTool({
        name: "duplicateProfileColumn",
        access: "write",
        description:
          "Copy a column and its ordered photos and prompts into the same comparison. Read the comparison again for new content IDs.",
      }),
    )
    .input(z.object({ columnId: z.string() }))
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.duplicateColumn({
        columnId: input.columnId,
        userId: ctx.session.user.id,
      });
    }),

  // Add content (photo or prompt) to column
  addContentToColumn: protectedProcedure
    .meta(
      profileTool({
        name: "addProfileContent",
        access: "write",
        description:
          "Append one prompt and answer or one owned gallery photo to a column. Use addProfilePhotos for multiple photos.",
      }),
    )
    .input(
      z.object({
        columnId: z.string(),
        type: z.enum(["photo", "prompt"]),
        attachmentId: z.string().optional(),
        caption: z.string().optional(),
        prompt: z.string().optional(),
        answer: z.string().optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.addContentToColumn({
        ...input,
        userId: ctx.session.user.id,
      });
    }),

  // Add photo to column (legacy)
  addPhotoToColumn: protectedProcedure
    .input(
      z.object({
        columnId: z.string(),
        attachmentId: z.string(),
        caption: z.string().optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.addPhotoToColumn({
        ...input,
        userId: ctx.session.user.id,
      });
    }),

  // Bulk-add gallery photos to a column (transactional, order-preserving).
  addPhotosToColumn: protectedProcedure
    .meta(
      profileTool({
        name: "addProfilePhotos",
        access: "write",
        description:
          "Append owned gallery attachment IDs to one column in the supplied order. Check current content before retrying.",
      }),
    )
    .input(
      z.object({
        columnId: z.string(),
        photos: z
          .array(
            z.object({
              attachmentId: z.string(),
              caption: z.string().optional(),
            }),
          )
          .min(1),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.addPhotosToColumn({
        ...input,
        userId: ctx.session.user.id,
      });
    }),

  // Reorder content within a column
  reorderContent: protectedProcedure
    .meta(
      profileTool({
        name: "reorderProfileContent",
        access: "edit",
        description:
          "Set the order of photos and prompts within one column. Supply all content IDs and zero-based positions, never attachment IDs.",
      }),
    )
    .input(
      z.object({
        columnId: z.string(),
        contentOrders: z.array(
          z.object({
            id: z.string(),
            order: z.number(),
          }),
        ),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.reorderContent({
        ...input,
        userId: ctx.session.user.id,
      });
    }),

  // Reorder photos within a column (legacy)
  reorderPhotos: protectedProcedure
    .input(
      z.object({
        columnId: z.string(),
        photoOrders: z.array(
          z.object({
            id: z.string(),
            order: z.number(),
          }),
        ),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.reorderPhotos({
        ...input,
        userId: ctx.session.user.id,
      });
    }),

  // Update content (caption, prompt, answer)
  updateContent: protectedProcedure
    .meta(
      profileTool({
        name: "updateProfileContent",
        access: "edit",
        description:
          "Edit a single existing photo caption or prompt and answer by content ID. An empty caption removes it. A crop sets how this app frames the photo.",
      }),
    )
    .input(
      z.object({
        contentId: z.string(),
        caption: z.string().optional(),
        crop: photoCropSchema
          .nullable()
          .optional()
          .describe(
            "How this app shows the photo: x and y are the point held, as CSS object-position percentages, and zoom is 1 to 2.5. Null removes the crop.",
          ),
        prompt: z.string().optional(),
        answer: z.string().optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.updateContent({
        ...input,
        userId: ctx.session.user.id,
      });
    }),

  // Delete content from column
  deleteContent: protectedProcedure
    .meta(
      profileTool({
        name: "removeProfileContent",
        access: "edit",
        description:
          "Remove one content item from the specified profile by content ID. The gallery photo remains. Only remove requested content.",
      }),
    )
    .input(z.object({ contentId: z.string() }))
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.deleteContentFromColumn({
        contentId: input.contentId,
        userId: ctx.session.user.id,
      });
    }),

  // Delete photo from column (legacy)
  deletePhoto: protectedProcedure
    .input(z.object({ photoId: z.string() }))
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.deletePhotoFromColumn({
        photoId: input.photoId,
        userId: ctx.session.user.id,
      });
    }),

  // Create feedback on content item or column
  createFeedback: protectedProcedure
    .input(
      z
        .object({
          contentId: z.string().optional(),
          columnId: z.string().optional(),
          comparisonId: z.string().optional(),
          rating: z.number().optional(),
          body: z.string().max(2000).optional(),
        })
        .refine(
          (data) => data.contentId || data.columnId || data.comparisonId,
          "Must target content, column or comparison",
        )
        .refine(
          (data) => data.rating !== undefined || data.body,
          "Must provide rating or comment",
        ),
    )
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.createFeedback({
        ...input,
        authorId: ctx.session.user.id,
      });
    }),

  // Update feedback
  updateFeedback: protectedProcedure
    .input(
      z.object({
        feedbackId: z.string(),
        rating: z.number().optional(),
        body: z.string().max(2000).optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.updateFeedback({
        ...input,
        userId: ctx.session.user.id,
      });
    }),

  // Delete feedback
  deleteFeedback: protectedProcedure
    .input(z.object({ feedbackId: z.string() }))
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.deleteFeedback({
        feedbackId: input.feedbackId,
        userId: ctx.session.user.id,
      });
    }),

  // Get feedback (for share page - public)
  getFeedback: publicProcedure
    .input(
      z.object({
        comparisonId: z.string().optional(),
        contentId: z.string().optional(),
        columnId: z.string().optional(),
      }),
    )
    .handler(async ({ input }) => {
      if (input.contentId) {
        return ProfileComparisonService.getFeedbackForContent(input.contentId);
      }
      if (input.columnId) {
        return ProfileComparisonService.getFeedbackForColumn(input.columnId);
      }
      if (input.comparisonId) {
        return ProfileComparisonService.getFeedbackForComparison(
          input.comparisonId,
        );
      }
      throw new Error("Must provide comparisonId, contentId, or columnId");
    }),

  // Get feedback for attachment across columns
  getFeedbackForAttachment: publicProcedure
    .input(z.object({ attachmentId: z.string() }))
    .handler(async ({ input }) => {
      return ProfileComparisonService.getFeedbackForAttachment(
        input.attachmentId,
      );
    }),

  // Update anonymous user's name (only for anonymous users)
  updateAnonymousUserName: protectedProcedure
    .input(z.object({ name: z.string().trim().min(1) }))
    .handler(async ({ context: ctx, input }) => {
      const userId = ctx.session.user.id;

      // Verify user is anonymous
      const user = await ctx.db.query.userTable.findFirst({
        where: eq(userTable.id, userId),
      });

      if (!user) {
        throw new DomainError({
          code: "NOT_FOUND",
          message: "User not found",
        });
      }

      if (!user.isAnonymous) {
        throw new DomainError({
          code: "FORBIDDEN",
          message: "This endpoint is only available for anonymous users",
        });
      }

      // Update user name
      const [updatedUser] = await ctx.db
        .update(userTable)
        .set({ name: input.name })
        .where(eq(userTable.id, userId))
        .returning();

      if (!updatedUser) {
        throw new DomainError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update user name",
        });
      }

      return updatedUser;
    }),

  // Get comparison + photos for friend creation (public)
  getForFriendCreation: publicProcedure
    .input(z.object({ shareKey: z.string() }))
    .handler(async ({ input }) => {
      return ProfileComparisonService.getForFriendCreation(input.shareKey);
    }),

  // Create column from friend (requires anonymous session)
  createFriendColumn: protectedProcedure
    .input(
      z.object({
        shareKey: z.string(),
        columnLabel: z.string().min(1).max(100),
        photoAttachmentIds: z.array(z.string()).min(1).max(6),
        dataProvider: z.enum(dataProviderEnum.enumValues).optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.createFriendColumn({
        ...input,
        userId: ctx.session.user.id,
      });
    }),

  // The viewer's own photo verdicts on a shared comparison (none when signed out)
  getMyVerdicts: publicProcedure
    .input(z.object({ shareKey: z.string() }))
    .handler(async ({ context: ctx, input }) => {
      const userId = ctx.session?.user.id;
      if (!userId) return [];
      return PhotoVerdictService.getMyVerdicts(input.shareKey, userId);
    }),

  // A friend's rating and suggested change for one photo (guests included)
  setVerdict: protectedProcedure
    .input(
      z.object({
        shareKey: z.string(),
        attachmentId: z.string(),
        rating: z
          .union([z.literal(-1), z.literal(1), z.literal(2)])
          .nullable()
          .optional(),
        suggestion: z.enum(photoVerdictSuggestions).nullable().optional(),
        crop: photoCropSchema.nullable().optional(),
        position: z
          .number()
          .int()
          .min(1)
          .max(MAX_PROFILE_PHOTOS)
          .nullable()
          .optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      return PhotoVerdictService.setVerdict({
        ...input,
        authorId: ctx.session.user.id,
      });
    }),

  // The owner's summary of what friends said, photo by photo
  getVerdictSummary: protectedProcedure
    .input(z.object({ comparisonId: z.string() }))
    .handler(async ({ context: ctx, input }) => {
      return PhotoVerdictService.getVerdictSummary(
        input.comparisonId,
        ctx.session.user.id,
      );
    }),

  // Get photo summary with ranking
  getPhotoSummary: protectedProcedure
    .input(z.object({ comparisonId: z.string() }))
    .handler(async ({ context: ctx, input }) => {
      return ProfileComparisonService.getPhotoSummary(
        input.comparisonId,
        ctx.session.user.id,
      );
    }),
};
