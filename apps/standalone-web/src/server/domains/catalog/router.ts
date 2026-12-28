import { DomainError } from "@/server/domains/error";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";

import {
  CATALOG_CATEGORIES,
  CATALOG_CATEGORY_KEYS,
  catalogEntryBelongsToCategory,
  catalogEntryMatchesLocation,
  getCatalogEntryCategoryKeys,
  isCatalogLocationFilterKey,
  type CatalogLocationFilterKey,
} from "@/lib/catalog";
import { insertedRow } from "@/server/db/returning";
import {
  catalogEntryClaimTable,
  catalogEntryTable,
  catalogRequestTable,
  catalogSubmissionTable,
} from "@/server/db/schema";
import { publicFormProcedure, publicProcedure } from "../procedure";

const categorySchema = z.enum(CATALOG_CATEGORY_KEYS);
const locationFilterSchema = z.custom<CatalogLocationFilterKey>(
  (value) => typeof value === "string" && isCatalogLocationFilterKey(value),
  "Unknown catalog location",
);

export const catalogRouter = {
  overview: publicProcedure.handler(async ({ context: ctx }) => {
    const [publishedEntries, featuredEntries] = await Promise.all([
      ctx.db
        .select({
          primaryCategory: catalogEntryTable.primaryCategory,
          data: catalogEntryTable.data,
        })
        .from(catalogEntryTable)
        .where(eq(catalogEntryTable.status, "PUBLISHED"))
        .orderBy(asc(catalogEntryTable.name)),
      ctx.db
        .select()
        .from(catalogEntryTable)
        .where(eq(catalogEntryTable.status, "PUBLISHED"))
        .orderBy(
          desc(catalogEntryTable.featured),
          desc(catalogEntryTable.editorialPick),
          asc(catalogEntryTable.name),
        )
        .limit(6),
    ]);

    const counts = CATALOG_CATEGORY_KEYS.map((category) => ({
      category,
      count: publishedEntries.filter((entry) =>
        getCatalogEntryCategoryKeys(entry.primaryCategory, entry.data).includes(
          category,
        ),
      ).length,
    })).filter(({ count }) => count > 0);

    return { counts, featuredEntries };
  }),

  list: publicProcedure
    .input(
      z.object({
        category: categorySchema,
        location: locationFilterSchema.optional(),
        includeRemote: z.boolean().default(false),
        tags: z.array(z.string().min(1).max(60)).max(8).default([]),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const entries = await ctx.db
        .select()
        .from(catalogEntryTable)
        .where(eq(catalogEntryTable.status, "PUBLISHED"))
        .orderBy(
          desc(catalogEntryTable.featured),
          desc(catalogEntryTable.editorialPick),
          asc(catalogEntryTable.name),
        );

      const filteredEntries = entries.filter((entry) => {
        if (
          !catalogEntryBelongsToCategory(
            entry.primaryCategory,
            entry.data,
            input.category,
          )
        ) {
          return false;
        }
        const locationMode = CATALOG_CATEGORIES[input.category].locationMode;
        const matchesAvailability =
          locationMode === "global"
            ? true
            : input.location
              ? catalogEntryMatchesLocation(
                  entry.data,
                  input.location,
                  input.category,
                ) ||
                (locationMode === "service_area" &&
                  input.includeRemote &&
                  entry.remote)
              : locationMode === "service_area" && input.includeRemote
                ? entry.remote
                : true;
        return (
          matchesAvailability &&
          input.tags.every((tag) => entry.data.tags?.includes(tag))
        );
      });

      return {
        entries: filteredEntries,
        totalCount: filteredEntries.length,
      };
    }),

  byLocation: publicProcedure
    .input(
      z.object({
        location: locationFilterSchema,
        includeRemote: z.boolean().default(false),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const allEntries = await ctx.db
        .select()
        .from(catalogEntryTable)
        .where(eq(catalogEntryTable.status, "PUBLISHED"))
        .orderBy(
          asc(catalogEntryTable.primaryCategory),
          desc(catalogEntryTable.featured),
          desc(catalogEntryTable.editorialPick),
          asc(catalogEntryTable.name),
        );

      const entries = allEntries.filter((entry) => {
        const locationMode =
          CATALOG_CATEGORIES[entry.primaryCategory].locationMode;
        return (
          catalogEntryMatchesLocation(
            entry.data,
            input.location,
            entry.primaryCategory,
          ) ||
          (locationMode === "service_area" &&
            input.includeRemote &&
            entry.remote)
        );
      });

      return { entries, totalCount: entries.length };
    }),

  bySlug: publicProcedure
    .input(z.object({ slug: z.string().min(1).max(180) }))
    .handler(async ({ context: ctx, input }) => {
      const entry = await ctx.db.query.catalogEntryTable.findFirst({
        where: and(
          eq(catalogEntryTable.slug, input.slug),
          eq(catalogEntryTable.status, "PUBLISHED"),
        ),
      });

      if (!entry) {
        throw new DomainError({
          code: "NOT_FOUND",
          message: "Listing not found",
        });
      }

      return entry;
    }),

  requestHelp: publicFormProcedure("catalog_request")
    .input(
      z.object({
        category: categorySchema,
        targetEntryId: z.string().optional(),
        email: z.email(),
        brief: z.string().trim().min(10).max(3000),
        locationKey: locationFilterSchema.optional(),
        remote: z.boolean().default(false),
        timeline: z.string().trim().max(120).optional(),
        budget: z.string().trim().max(120).optional(),
        broadcastConsent: z.boolean().default(false),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const locationMode = CATALOG_CATEGORIES[input.category].locationMode;
      if (input.targetEntryId) {
        const target = await ctx.db.query.catalogEntryTable.findFirst({
          where: and(
            eq(catalogEntryTable.id, input.targetEntryId),
            eq(catalogEntryTable.status, "PUBLISHED"),
          ),
          columns: { id: true },
        });
        if (!target) {
          throw new DomainError({
            code: "NOT_FOUND",
            message: "The requested listing is no longer available",
          });
        }
      }

      const request = insertedRow(
        await ctx.db
          .insert(catalogRequestTable)
          .values({
            requesterUserId: ctx.session?.user.id,
            anonymousSessionId: ctx.session?.session.id,
            contactEmail: input.email.toLowerCase(),
            targetEntryId: input.targetEntryId,
            category: input.category,
            visibility: "PRIVATE",
            data: {
              brief: input.brief,
              locationKey:
                locationMode === "global" ? undefined : input.locationKey,
              remote: locationMode === "service_area" && input.remote,
              timeline: input.timeline,
              budget: input.budget,
              broadcastConsent: input.broadcastConsent,
            },
          })
          .returning({ id: catalogRequestTable.id }),
      );

      return { id: request.id };
    }),

  submitListing: publicFormProcedure("catalog_listing")
    .input(
      z.object({
        name: z.string().trim().min(2).max(180),
        category: categorySchema,
        email: z.email(),
        website: z.url().optional(),
        description: z.string().trim().min(20).max(3000),
        locationKey: locationFilterSchema.optional(),
        remote: z.boolean().default(false),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const locationMode = CATALOG_CATEGORIES[input.category].locationMode;
      const submission = insertedRow(
        await ctx.db
          .insert(catalogSubmissionTable)
          .values({
            submitterUserId: ctx.session?.user.id,
            contactEmail: input.email.toLowerCase(),
            name: input.name,
            category: input.category,
            data: {
              website: input.website,
              description: input.description,
              locationKey:
                locationMode === "global" ? undefined : input.locationKey,
              remote: locationMode === "service_area" && input.remote,
            },
          })
          .returning({ id: catalogSubmissionTable.id }),
      );

      return { id: submission.id };
    }),

  claim: publicFormProcedure("catalog_claim")
    .input(
      z.object({
        entryId: z.string(),
        email: z.email(),
        relationship: z.string().trim().min(3).max(160),
        note: z.string().trim().max(1200).optional(),
        officialUrl: z.url().optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      const entry = await ctx.db.query.catalogEntryTable.findFirst({
        where: eq(catalogEntryTable.id, input.entryId),
        columns: { id: true, claimedAt: true },
      });

      if (!entry) {
        throw new DomainError({
          code: "NOT_FOUND",
          message: "Listing not found",
        });
      }
      if (entry.claimedAt) {
        throw new DomainError({
          code: "CONFLICT",
          message: "This listing is already claimed",
        });
      }

      const claim = insertedRow(
        await ctx.db
          .insert(catalogEntryClaimTable)
          .values({
            entryId: input.entryId,
            claimantUserId: ctx.session?.user.id,
            claimantEmail: input.email.toLowerCase(),
            evidence: {
              relationship: input.relationship,
              note: input.note,
              officialUrl: input.officialUrl,
            },
          })
          .returning({ id: catalogEntryClaimTable.id }),
      );

      return { id: claim.id };
    }),
};
