import { NextResponse } from "next/server";

import { processPhotoReviews } from "@/server/services/photo-review/photo-review.service";
import { countUploadJobs } from "@/server/services/upload-jobs/run";

export const dynamic = "force-dynamic";
export const maxDuration = 800;

/** Blurs and reviews the photos of recently uploaded profiles. */
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const run = await processPhotoReviews({ budgetMs: 700_000 });
  return NextResponse.json({
    ok: run.failed === 0,
    processedAt: new Date().toISOString(),
    run,
    queue: await countUploadJobs("PHOTOS"),
  });
}
