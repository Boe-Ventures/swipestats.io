import { eq, inArray } from "drizzle-orm";
import type { TransactionClient } from "@/server/db";
import { matchTable } from "@/server/db/schema";

// New matches start pending automatically. Repeat uploads invalidate their
// conversation receipts inside the same transaction as the source changes.
// The subscription-backed worker processes pending matches outside the request.
export async function queueTextRedactionInTx(
  tx: TransactionClient,
  // A new Raya file replaces the messages, so those start pending again.
  provider: "TINDER" | "HINGE",
  profileIds: string[],
) {
  const [onlyProfileId, ...otherProfileIds] = profileIds;
  if (onlyProfileId === undefined) return;
  const column =
    provider === "TINDER"
      ? matchTable.tinderProfileId
      : matchTable.hingeProfileId;
  await tx
    .update(matchTable)
    .set({ textRedaction: null })
    .where(
      otherProfileIds.length === 0
        ? eq(column, onlyProfileId)
        : inArray(column, profileIds),
    );
}
