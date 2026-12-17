import { NextResponse } from "next/server";

import { processPendingRealConversations } from "@/server/services/real-conversations/real-conversations.service";

export const dynamic = "force-dynamic";
export const maxDuration = 800;

/**
 * Safety net for owner-requested estimates: finishes profiles whose waitUntil
 * job was cut short or failed. Only PENDING rows (or stale RUNNING claims) are
 * processed, so a profile is never estimated unless its owner asked (or an
 * operator ran the explicit backfill).
 */
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const summary = await processPendingRealConversations({
    limit: 25,
    budgetMs: 700_000,
  });
  return NextResponse.json({
    ok: summary.failed === 0,
    processedAt: new Date().toISOString(),
    ...summary,
  });
}
