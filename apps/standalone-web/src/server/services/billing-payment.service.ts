import { applyAttributionRevocations } from "./attribution-context.service";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { withTransaction } from "@/server/db";
import {
  billingCheckoutTable,
  campaignConversionTable,
  billingPaymentTable,
  userTable,
} from "@/server/db/schema";

const orderSchema = z
  .object({
    id: z.string().min(1).max(100),
    attributes: z.object({
      status: z.enum(["paid", "refunded", "partial_refund"]),
      total: z.number().int().nonnegative().max(2_147_483_647),
      currency: z
        .string()
        .regex(/^[A-Za-z]{3}$/)
        .transform((v) => v.toLowerCase()),
      refunded_amount: z.number().int().nonnegative().optional().default(0),
      created_at: z.iso.datetime({ offset: true }),
      test_mode: z.boolean(),
      first_order_item: z.object({ variant_id: z.number().int().positive() }),
    }),
  })
  .refine(
    (order) => order.attributes.refunded_amount <= order.attributes.total,
    "Refund exceeds payment",
  );

/** Only signed order webhooks call this boundary. Amounts remain provider cents. */
export async function recordSubscriptionOrder(input: {
  order: unknown;
  refund: boolean;
  userId: string;
  checkoutAttemptId?: string;
  testMode: boolean;
  tier: "PLUS" | "ELITE";
  billingPeriod: "monthly" | "yearly" | "lifetime";
}) {
  const order = orderSchema.parse(input.order);
  const attrs = order.attributes;
  if (attrs.test_mode !== input.testMode)
    throw new Error("Order mode does not match webhook mode");
  if (!input.refund && attrs.status !== "paid")
    throw new Error("Order is not paid");
  if (input.refund && attrs.refunded_amount === 0)
    throw new Error("Refund amount is missing");
  const id = `lemon_squeezy:${input.testMode ? "test" : "live"}:order:${order.id}`;

  return withTransaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(billingPaymentTable)
      .where(eq(billingPaymentTable.id, id));
    if (existing && !input.refund) return { payment: existing, created: false };

    const [checkout] = input.checkoutAttemptId
      ? await tx
          .select()
          .from(billingCheckoutTable)
          .where(eq(billingCheckoutTable.id, input.checkoutAttemptId))
      : [];
    if (
      checkout &&
      (checkout.testMode !== input.testMode ||
        checkout.providerVariantId !==
          String(attrs.first_order_item.variant_id))
    ) {
      throw new Error("Order does not match checkout");
    }
    // Guest conversion transfers the checkout FK. The provider's original
    // user_id can be stale; the saved checkout is the authoritative owner.
    const userId = existing
      ? existing.userId
      : (checkout?.userId ?? input.userId);
    const [owner] = userId
      ? await tx
          .select({
            id: userTable.id,
            revoked: userTable.attributionRevocations,
          })
          .from(userTable)
          .where(eq(userTable.id, userId))
          .for("update")
      : [];
    if (!existing && !owner)
      throw new Error("Billing account no longer exists. Contact support.");
    const [inserted] = await tx
      .insert(billingPaymentTable)
      .values({
        id,
        orderId: order.id,
        userId: owner?.id ?? null,
        checkoutAttemptId: checkout?.id ?? null,
        tier: input.tier,
        billingPeriod: input.billingPeriod,
        amount: attrs.total,
        currency: attrs.currency,
        refundedAmount: attrs.refunded_amount,
        testMode: input.testMode,
        paidAt: new Date(attrs.created_at),
      })
      .onConflictDoNothing()
      .returning();

    // Paid-order fact and outbound conversion commit together. Provider retries
    // cannot create a second Purchase or lose the queue record after commit.
    if (inserted && !input.refund && owner && attrs.total > 0) {
      await tx
        .insert(campaignConversionTable)
        .values({
          id,
          userId: owner.id,
          eventName: "Purchase",
          occurredAt: inserted.paidAt,
          nextAttemptAt: new Date(),
          testMode: input.testMode,
          amount: inserted.amount,
          currency: inserted.currency,
          ...applyAttributionRevocations(
            {
              acquisition: checkout?.acquisition ?? null,
              advertising: checkout?.advertising ?? null,
              analyticsConsent: checkout?.analyticsConsent ?? null,
            },
            owner.revoked,
          ),
        })
        .onConflictDoNothing();
    }

    // The first signed notification can be a partial refund. Retained paid
    // value still grants access. Only the inserting transaction may grant it,
    // so late paid or partial-refund notifications cannot undo a full refund.
    if (
      inserted &&
      owner &&
      input.billingPeriod === "lifetime" &&
      (!input.refund || inserted.refundedAmount < inserted.amount)
    ) {
      await tx
        .update(userTable)
        .set({
          swipestatsTier: input.tier,
          isLifetime: true,
          subscriptionCurrentPeriodEnd: null,
        })
        .where(eq(userTable.id, owner.id));
    }

    if (input.refund) {
      // Refund totals are cumulative. A late/replayed notification must never
      // undo a later refund, and a later order_created must not restore access.
      const [payment] = await tx
        .update(billingPaymentTable)
        .set({
          refundedAmount: sql`greatest(${billingPaymentTable.refundedAmount}, ${attrs.refunded_amount})`,
        })
        .where(
          and(
            eq(billingPaymentTable.id, id),
            eq(billingPaymentTable.amount, attrs.total),
            eq(billingPaymentTable.currency, attrs.currency),
          ),
        )
        .returning();
      if (!payment) throw new Error("Refund does not match payment");
      if (
        owner &&
        input.billingPeriod === "lifetime" &&
        payment.refundedAmount === payment.amount
      ) {
        const [otherLifetime] = await tx
          .select({ id: billingPaymentTable.id })
          .from(billingPaymentTable)
          .where(
            and(
              eq(billingPaymentTable.userId, owner.id),
              ne(billingPaymentTable.id, id),
              eq(billingPaymentTable.billingPeriod, "lifetime"),
              sql`${billingPaymentTable.refundedAmount} < ${billingPaymentTable.amount}`,
            ),
          )
          .limit(1);
        if (!otherLifetime)
          await tx
            .update(userTable)
            .set({
              swipestatsTier: "FREE",
              isLifetime: false,
              subscriptionCurrentPeriodEnd: null,
            })
            .where(
              and(
                eq(userTable.id, owner.id),
                eq(userTable.isLifetime, true),
                eq(userTable.swipestatsTier, input.tier),
              ),
            );
      }
      return { payment, created: false };
    }

    // Parallel deliveries return the existing payment without another conversion.
    const [payment] = inserted
      ? [inserted]
      : await tx
          .select()
          .from(billingPaymentTable)
          .where(eq(billingPaymentTable.id, id));
    if (!payment) throw new Error("Payment was not recorded");
    return { payment, created: !!inserted };
  });
}
