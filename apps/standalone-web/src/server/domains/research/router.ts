import { eq, and } from "drizzle-orm";

import { DomainError } from "@/server/domains/error";
import { z } from "zod";
import { waitUntil } from "@vercel/functions";

import { datasetExportTable } from "@/server/db/schema";
import {
  createDatasetCheckout,
  validateDatasetLicenseKey,
  getOrderFromLicenseKey,
  isDatasetVariant,
  getDatasetTierFromVariant,
  DATASET_PRODUCTS,
  isPurchasableDatasetTier,
} from "@/server/services/lemonSqueezy.service";
import { datasetCheckoutSurfaceSchema } from "@/lib/validators";
import {
  ensureDatasetExportForLicense,
  generateDatasetForExport,
  assertDatasetAvailability,
  getStandardDatasetAvailability,
} from "@/server/services/datasetExport.service";
import { trackServerEvent } from "@/server/services/analytics.service";

import { isExportExpired } from "@/lib/research/access-policy";

import { publicProcedure, adminProcedure } from "../procedure";

// NOTE: If you change the export format (filename, content-type, compression),
// also update the download route at src/app/api/download/route.ts
export const researchRouter = {
  availability: publicProcedure.handler(() => getStandardDatasetAvailability()),
  // Generate checkout URL for dataset purchase
  createCheckout: publicProcedure
    .input(
      z.object({
        tier: z.enum(["STARTER", "STANDARD", "FRESH", "PREMIUM"]),
        email: z.string().email().optional(),
        quantity: z.number().int().min(1).max(12).default(1),
        surface: datasetCheckoutSurfaceSchema.optional(),
      }),
    )
    .handler(async ({ context: ctx, input }) => {
      try {
        if (input.tier !== "STANDARD" && input.quantity !== 1) {
          throw new Error(
            "Larger quantities are available for the Standard dataset.",
          );
        }
        await assertDatasetAvailability(input.tier, input.quantity);
        const checkout = await createDatasetCheckout(
          input.tier,
          input.email,
          input.surface,
          input.quantity,
        );

        trackServerEvent(
          ctx.session?.user.id ??
            `dataset_checkout:${checkout.checkoutAttemptId}`,
          "dataset_checkout_created",
          {
            productLine: "dataset",
            billingProvider: checkout.billingProvider,
            checkoutAttemptId: checkout.checkoutAttemptId,
            surface: input.surface ?? "research_pricing",
            tier: input.tier,
            amount: checkout.amount,
            currency: checkout.currency,
            providerVariantId: checkout.providerVariantId,
            hasPrefilledEmail: Boolean(input.email),
            testMode: checkout.testMode,
          },
          { consent: ctx.analyticsConsent },
        );

        return { checkoutUrl: checkout.checkoutUrl };
      } catch (error) {
        throw new DomainError({
          code: "INTERNAL_SERVER_ERROR",
          message:
            error instanceof Error
              ? error.message
              : "Failed to create checkout",
        });
      }
    }),

  // Read local export status; validate with the provider only for missing exports.
  getExportByLicenseKey: publicProcedure
    .input(z.object({ licenseKey: z.string().min(1).max(512) }))
    .handler(async ({ context: ctx, input }) => {
      // The stored license is the bearer credential for this status summary.
      const existingExport = await ctx.db.query.datasetExportTable.findFirst({
        where: eq(datasetExportTable.licenseKey, input.licenseKey),
      });

      if (existingExport) {
        if (
          existingExport.tier === "ACADEMIC" ||
          isExportExpired(existingExport.expiresAt)
        ) {
          throw new DomainError({
            code: "FORBIDDEN",
            message: "This dataset license is invalid or has expired.",
          });
        }
        const product = DATASET_PRODUCTS[existingExport.tier];
        return {
          found: true,
          export: {
            id: existingExport.id,
            tier: existingExport.tier,
            status: existingExport.status,
            profileCount: existingExport.profileCount,
            downloadAvailable:
              existingExport.status === "READY" &&
              Boolean(existingExport.blobUrl),
            blobSize: existingExport.blobSize,
            downloadCount: existingExport.downloadCount,
            maxDownloads: existingExport.maxDownloads,
            downloadsRemaining: Math.max(
              0,
              existingExport.maxDownloads - existingExport.downloadCount,
            ),
            expiresAt: existingExport.expiresAt,
            generatedAt: existingExport.generatedAt,
            price:
              product.price *
              (existingExport.profileCount / product.profileCount),
          },
        };
      }

      // Recover a missing export only after current purchase validation.
      const validation = await validateDatasetLicenseKey(input.licenseKey);
      if (!validation.valid)
        throw new DomainError({
          code: "FORBIDDEN",
          message: "This dataset license is invalid or no longer active.",
        });

      // Fetch the order to determine tier
      const orderDetails = await getOrderFromLicenseKey(input.licenseKey);

      if (!orderDetails || !isDatasetVariant(orderDetails.variantId)) {
        throw new DomainError({
          code: "BAD_REQUEST",
          message: "License key is not for a dataset product.",
        });
      }

      // 4. Create export record and trigger generation
      const datasetTier = getDatasetTierFromVariant(orderDetails.variantId);

      if (!datasetTier || datasetTier !== validation.tier) {
        throw new DomainError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Unable to determine dataset tier from order.",
        });
      }

      // 5. Try to create export record (handle webhook/request races)
      const { exportRecord, created } = await ensureDatasetExportForLicense({
        licenseKey: input.licenseKey,
        licenseKeyId: validation.licenseKeyId?.toString(),
        orderId: orderDetails.orderId,
        tier: datasetTier,
        quantity: orderDetails.quantity,
        customerEmail: orderDetails.customerEmail,
        expiresAt: validation.expiresAt ? new Date(validation.expiresAt) : null,
      });

      if (!exportRecord) {
        throw new DomainError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create or retrieve export record.",
        });
      }

      // A race can hand back an existing row, which may hold the legacy
      // ACADEMIC tier (no product); reject it like the stored-export path.
      const { tier } = exportRecord;
      if (!isPurchasableDatasetTier(tier)) {
        throw new DomainError({
          code: "FORBIDDEN",
          message: "This dataset license is invalid or has expired.",
        });
      }
      const product = DATASET_PRODUCTS[tier];

      if (created) {
        const exportId = exportRecord.id;

        trackServerEvent(
          ctx.session?.user.id ?? `dataset_export:${exportId}`,
          "dataset_export_queued",
          {
            exportId,
            orderId: exportRecord.orderId ?? null,
            licenseKeyId: exportRecord.licenseKeyId ?? undefined,
            tier,
            profileCount: exportRecord.profileCount,
            recency: product.recency,
            source: "download_page",
            alreadyExisted: false,
          },
          { consent: ctx.analyticsConsent },
        );

        waitUntil(
          generateDatasetForExport(exportId).catch((error) => {
            console.error(`Failed to generate dataset ${exportId}:`, error);
          }),
        );
      }

      return {
        found: true,
        export: {
          id: exportRecord.id,
          tier: exportRecord.tier,
          status: exportRecord.status,
          profileCount: exportRecord.profileCount,
          downloadAvailable:
            exportRecord.status === "READY" && Boolean(exportRecord.blobUrl),
          blobSize: exportRecord.blobSize,
          downloadCount: exportRecord.downloadCount,
          maxDownloads: exportRecord.maxDownloads,
          downloadsRemaining: Math.max(
            0,
            exportRecord.maxDownloads - exportRecord.downloadCount,
          ),
          expiresAt: exportRecord.expiresAt,
          generatedAt: exportRecord.generatedAt,
          price:
            product.price * (exportRecord.profileCount / product.profileCount),
        },
      };
    }),

  // Admin: list all exports
  listExports: adminProcedure
    .input(
      z
        .object({
          limit: z.number().min(1).max(100).default(50),
          offset: z.number().min(0).default(0),
        })
        .optional(),
    )
    .handler(async ({ context: ctx, input }) => {
      const limit = input?.limit ?? 50;
      const offset = input?.offset ?? 0;

      const exports = await ctx.db.query.datasetExportTable.findMany({
        columns: {
          id: true,
          tier: true,
          status: true,
          profileCount: true,
          downloadCount: true,
          maxDownloads: true,
          createdAt: true,
          generatedAt: true,
          expiresAt: true,
        },
        limit,
        offset,
        orderBy: (table, { desc }) => [desc(table.createdAt)],
      });

      return { exports };
    }),

  // Retry failed generation (public - license key is the auth)
  retryGeneration: publicProcedure
    .input(z.object({ licenseKey: z.string().min(1).max(512) }))
    .handler(async ({ context: ctx, input }) => {
      const exportRecord = await ctx.db.query.datasetExportTable.findFirst({
        where: eq(datasetExportTable.licenseKey, input.licenseKey),
      });

      if (!exportRecord) {
        throw new DomainError({
          code: "NOT_FOUND",
          message: "Export not found for this license key",
        });
      }

      const validation = await validateDatasetLicenseKey(input.licenseKey);
      if (
        !validation.valid ||
        validation.tier !== exportRecord.tier ||
        isExportExpired(exportRecord.expiresAt)
      ) {
        throw new DomainError({
          code: "FORBIDDEN",
          message: "This dataset license is invalid or has expired.",
        });
      }
      if (exportRecord.status !== "FAILED") {
        throw new DomainError({
          code: "BAD_REQUEST",
          message: "Can only retry failed exports",
        });
      }

      // Reset to PENDING and trigger generation
      const queued = await ctx.db
        .update(datasetExportTable)
        .set({ status: "PENDING", errorMessage: null })
        .where(
          and(
            eq(datasetExportTable.id, exportRecord.id),
            eq(datasetExportTable.status, "FAILED"),
          ),
        )
        .returning({ id: datasetExportTable.id });
      if (!queued.length) return { success: true };

      const product = DATASET_PRODUCTS[exportRecord.tier];
      trackServerEvent(
        ctx.session?.user.id ?? `dataset_export:${exportRecord.id}`,
        "dataset_export_queued",
        {
          exportId: exportRecord.id,
          orderId: exportRecord.orderId ?? null,
          licenseKeyId: exportRecord.licenseKeyId ?? undefined,
          tier: exportRecord.tier,
          profileCount: exportRecord.profileCount,
          recency: product.recency,
          source: "retry",
          alreadyExisted: true,
        },
        { consent: ctx.analyticsConsent },
      );

      // Trigger generation - waitUntil keeps the function alive after response
      waitUntil(
        generateDatasetForExport(exportRecord.id).catch((error) => {
          console.error("Failed to retry generation:", error);
        }),
      );

      return { success: true };
    }),
};
