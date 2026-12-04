import { createHash } from "node:crypto";
import { and, eq, isNull, isNotNull, lte } from "drizzle-orm";
import { waitUntil } from "@vercel/functions";
import { env } from "@/env";
import { db, withTransaction, type TransactionClient } from "@/server/db";
import {
  billingCheckoutTable,
  campaignConversionTable,
  userTable,
} from "@/server/db/schema";
import { CONSENT_VERSION, readConsent } from "@/lib/analytics/consent";
import { readAdvertisingTouch } from "@/lib/analytics/advertising";
import {
  conversionDeliveryMode,
  sendZernioConversion,
} from "@/server/clients/zernio-conversions.client";
import {
  resolveAttribution,
  currentAnalyticsConsent,
  applyAttributionRevocations,
} from "./attribution-context.service";
import type { DomainContext } from "@/server/domains/context";

export function uploadConversionId(uploadId: string) {
  return `upload:${createHash("sha256").update(uploadId).digest("hex")}`;
}

/** Called only after a server-confirmed upload, including its committed retry. */
export async function recordUploadConversion(
  ctx: DomainContext,
  uploadId: string,
  attribution: unknown,
) {
  if (!ctx.session) return null;
  const context = resolveAttribution(
    attribution,
    ctx.headers,
    ctx.analyticsConsent,
  );
  const id = uploadConversionId(uploadId);
  const inserted = await recordCampaignConversion({
    id,
    userId: ctx.session.user.id,
    eventName: "UploadCompleted",
    occurredAt: new Date(),
    nextAttemptAt: new Date(),
    testMode: process.env.VERCEL_ENV !== "production",
    ...context,
  });
  scheduleCampaignDelivery(id);
  return inserted ?? null;
}

export async function recordCampaignConversion(
  input: typeof campaignConversionTable.$inferInsert,
) {
  return withTransaction(async (tx) => {
    const [owner] = await tx
      .select({ revoked: userTable.attributionRevocations })
      .from(userTable)
      .where(eq(userTable.id, input.userId))
      .for("update");
    if (!owner) return null;
    const context = applyAttributionRevocations(
      {
        acquisition: input.acquisition ?? null,
        advertising: input.advertising ?? null,
        analyticsConsent: input.analyticsConsent ?? null,
      },
      owner.revoked,
    );
    const [row] = await tx
      .insert(campaignConversionTable)
      .values({ ...input, ...context })
      .onConflictDoNothing()
      .returning();
    return row ?? null;
  });
}

export async function clearAttributionInTx(
  tx: TransactionClient,
  userId: string,
  categories: { analytics: boolean; advertising: boolean },
) {
  if (!categories.analytics && !categories.advertising) return;
  const [owner] = await tx
    .select({ revoked: userTable.attributionRevocations })
    .from(userTable)
    .where(eq(userTable.id, userId))
    .for("update");
  if (!owner) return;
  const now = new Date().toISOString();
  await tx
    .update(userTable)
    .set({
      attributionRevocations: {
        ...owner.revoked,
        ...(categories.analytics ? { analytics: now } : {}),
        ...(categories.advertising ? { advertising: now } : {}),
      },
    })
    .where(eq(userTable.id, userId));
  for (const table of [billingCheckoutTable, campaignConversionTable]) {
    await tx
      .update(table)
      .set({
        ...(categories.analytics
          ? { acquisition: null, analyticsConsent: null }
          : {}),
        ...(categories.advertising ? { advertising: null } : {}),
      })
      .where(eq(table.userId, userId));
  }
}

export async function clearAttributionForUser(
  userId: string,
  categories = { analytics: true, advertising: true },
) {
  await withTransaction((tx) => clearAttributionInTx(tx, userId, categories));
}

export async function paymentAnalyticsContext(
  checkoutAttemptId: string | null,
  userId: string,
) {
  if (!checkoutAttemptId) return { consent: null, acquisition: null };
  const [checkout, user] = await Promise.all([
    db.query.billingCheckoutTable.findFirst({
      where: eq(billingCheckoutTable.id, checkoutAttemptId),
    }),
    db.query.userTable.findFirst({
      where: eq(userTable.id, userId),
      columns: { analyticsConsent: true, attributionRevocations: true },
    }),
  ]);
  const filtered = applyAttributionRevocations(
    {
      acquisition: checkout?.acquisition ?? null,
      analyticsConsent: checkout?.analyticsConsent ?? null,
      advertising: null,
    },
    user?.attributionRevocations ?? null,
  );
  const consent = currentAnalyticsConsent(
    filtered.analyticsConsent,
    readConsent(user?.analyticsConsent),
  );
  return { consent, acquisition: consent ? filtered.acquisition : null };
}

export function scheduleCampaignDelivery(id: string) {
  waitUntil(
    deliverCampaignConversions(id).catch(() => {
      /* Cron retries the durable record. */
    }),
  );
}

/** Bounded queue drain. Row locks prevent concurrent cron/webhook sends. */
export async function deliverCampaignConversions(id?: string) {
  const summary = { accepted: 0, failed: 0, skipped: 0 };
  const testMode = env.ZERNIO_CONVERSIONS_MODE === "test";
  if (!conversionDeliveryMode(testMode)) return summary;
  const now = new Date();
  const candidates = await db
    .select({ id: campaignConversionTable.id })
    .from(campaignConversionTable)
    .where(
      and(
        isNull(campaignConversionTable.acceptedAt),
        isNotNull(campaignConversionTable.advertising),
        eq(campaignConversionTable.testMode, testMode),
        lte(campaignConversionTable.nextAttemptAt, now),
        id ? eq(campaignConversionTable.id, id) : undefined,
      ),
    )
    .orderBy(campaignConversionTable.nextAttemptAt)
    .limit(10);
  for (const candidate of candidates) {
    await withTransaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(campaignConversionTable)
        .where(eq(campaignConversionTable.id, candidate.id))
        .for("update", { skipLocked: true });
      if (
        !row ||
        row.acceptedAt ||
        !row.advertising ||
        row.nextAttemptAt > now ||
        !conversionDeliveryMode(row.testMode)
      ) {
        summary.skipped++;
        return;
      }
      const [owner] = await tx
        .select({
          consent: userTable.analyticsConsent,
          revoked: userTable.attributionRevocations,
        })
        .from(userTable)
        .where(eq(userTable.id, row.userId));
      const durable = readConsent(owner?.consent);
      const filtered = applyAttributionRevocations(row, owner?.revoked ?? null);
      if (
        !owner ||
        !filtered.advertising ||
        row.advertising.consent.version !== CONSENT_VERSION ||
        !row.advertising.consent.preferences.advertising ||
        durable?.preferences.advertising === false ||
        !readAdvertisingTouch(row.advertising) ||
        now.getTime() - row.occurredAt.getTime() > 6 * 86400000
      ) {
        await tx
          .update(campaignConversionTable)
          .set({ advertising: null, lastError: "consent_or_context_expired" })
          .where(eq(campaignConversionTable.id, row.id));
        summary.skipped++;
        return;
      }
      try {
        await sendZernioConversion({ ...row, ...filtered });
        await tx
          .update(campaignConversionTable)
          .set({ acceptedAt: now, attempts: row.attempts + 1, lastError: null })
          .where(eq(campaignConversionTable.id, row.id));
        summary.accepted++;
      } catch (error) {
        // Only our bounded error codes, never provider bodies or customer data.
        const message =
          error instanceof Error &&
          /^(zernio_[a-z_0-9]+|destination_not_configured)$/.test(error.message)
            ? error.message
            : "delivery_failed";
        await tx
          .update(campaignConversionTable)
          .set({
            attempts: row.attempts + 1,
            lastError: message,
            requestRevision:
              row.requestRevision +
              (message === "zernio_destination_not_accepted" ? 1 : 0),
            nextAttemptAt: new Date(
              now.getTime() +
                Math.min(3600000, 60000 * 2 ** Math.min(row.attempts, 6)),
            ),
          })
          .where(eq(campaignConversionTable.id, row.id));
        summary.failed++;
      }
    });
  }
  return summary;
}
