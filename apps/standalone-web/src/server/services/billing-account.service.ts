import { eq, sql } from "drizzle-orm";
import type { TransactionClient } from "@/server/db";
import {
  billingAccountAliasTable,
  userTable,
  type User,
} from "@/server/db/schema";

type BillingFields = Pick<
  User,
  | "swipestatsTier"
  | "isLifetime"
  | "subscriptionProviderId"
  | "subscriptionCurrentPeriodEnd"
>;

// A transaction lock makes callback-before-conversion and conversion-before-
// callback equivalent. Never hold this lock across a provider/network request.
export async function lockBillingAccountsInTx(tx: TransactionClient) {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended('swipestats:billing-account-transfer', 0))`,
  );
}

export async function resolveBillingAccountInTx(
  tx: TransactionClient,
  originalId: string,
): Promise<(BillingFields & Pick<User, "id">) | null> {
  const alias = await tx.query.billingAccountAliasTable.findFirst({
    where: eq(billingAccountAliasTable.previousUserId, originalId),
    columns: { userId: true },
  });
  const [user] = await tx
    .select({
      id: userTable.id,
      swipestatsTier: userTable.swipestatsTier,
      isLifetime: userTable.isLifetime,
      subscriptionProviderId: userTable.subscriptionProviderId,
      subscriptionCurrentPeriodEnd: userTable.subscriptionCurrentPeriodEnd,
    })
    .from(userTable)
    .where(eq(userTable.id, alias?.userId ?? originalId))
    .for("update")
    .limit(1);
  return user ?? null;
}

function hasBillingHistory(user: BillingFields) {
  return (
    user.swipestatsTier !== "FREE" ||
    user.isLifetime ||
    !!user.subscriptionProviderId ||
    !!user.subscriptionCurrentPeriodEnd
  );
}

export function getGuestBillingTransfer(
  source: BillingFields & Pick<User, "isAnonymous">,
  destination: BillingFields & Pick<User, "isAnonymous">,
): Partial<BillingFields> {
  if (source.isAnonymous !== true || destination.isAnonymous !== false) {
    throw new Error(
      "Billing can transfer only from an authenticated guest to a registered account.",
    );
  }
  if (!hasBillingHistory(source)) return {};
  if (hasBillingHistory(destination)) {
    throw new Error(
      "Both accounts have billing history. Contact support to combine them without losing a purchase; neither account has been changed.",
    );
  }
  return {
    swipestatsTier: source.swipestatsTier,
    isLifetime: source.isLifetime,
    subscriptionProviderId: source.subscriptionProviderId,
    subscriptionCurrentPeriodEnd: source.subscriptionCurrentPeriodEnd,
  };
}

// Called only inside Better Auth's authenticated onLinkAccount transfer, after
// ownership/collision checks. A Tinder ID or receipt email is not authorization.
export async function recordGuestBillingTransferInTx(
  tx: TransactionClient,
  fromUserId: string,
  toUserId: string,
) {
  await tx
    .update(billingAccountAliasTable)
    .set({ userId: toUserId })
    .where(eq(billingAccountAliasTable.userId, fromUserId));
  await tx
    .insert(billingAccountAliasTable)
    .values({ previousUserId: fromUserId, userId: toUserId });
}
