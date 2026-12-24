import { NextResponse } from "next/server";

import { processMessageRedactions } from "@/server/services/message-redaction/message-redaction.service";
import { countUploadJobs } from "@/server/services/upload-jobs/run";

export const dynamic = "force-dynamic";
export const maxDuration = 800;

/** Redacts the chats of recently uploaded profiles for research use. */
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const run = await processMessageRedactions({ budgetMs: 700_000 });
  return NextResponse.json({
    ok: run.failed === 0,
    processedAt: new Date().toISOString(),
    run,
    queue: await countUploadJobs("MESSAGES"),
  });
}
