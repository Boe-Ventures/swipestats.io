/**
 * Exports the demo profile that the marketing pages show. The file is public:
 * toDemoJson decides which fields go in it.
 * Run with: bun run src/scripts/demo/export-demo-profile.ts
 */

import { toDemoJson } from "@/lib/demo-profile";
import { db } from "@/server/db";
import { eq, desc } from "drizzle-orm";
import {
  tinderProfileTable,
  tinderUsageTable,
  profileMetaTable,
  eventTable,
} from "@/server/db/schema";
import { writeFileSync } from "fs";
import { join } from "path";

const DEMO_PROFILE_ID =
  "862b4f91e365c43dc5d7cf5483c710bcd235f4913472cfa8e3cb147075988553";

async function exportDemoProfile() {
  console.log("Fetching demo profile...");

  // Fetch the base profile
  const profile = await db.query.tinderProfileTable.findFirst({
    where: eq(tinderProfileTable.tinderId, DEMO_PROFILE_ID),
  });

  if (!profile) {
    throw new Error(`Profile ${DEMO_PROFILE_ID} not found`);
  }

  console.log("Found profile:", profile.tinderId);

  // Fetch usage data
  const usage = await db.query.tinderUsageTable.findMany({
    where: eq(tinderUsageTable.tinderProfileId, DEMO_PROFILE_ID),
  });

  console.log(`Found ${usage.length} usage records`);

  // Fetch profile meta
  const meta = await db.query.profileMetaTable.findFirst({
    where: eq(profileMetaTable.tinderProfileId, DEMO_PROFILE_ID),
  });

  if (!meta) {
    throw new Error(`Profile ${DEMO_PROFILE_ID} has no computed meta`);
  }

  // Fetch events for the user who owns this profile
  const events = profile.userId
    ? await db.query.eventTable.findMany({
        where: eq(eventTable.userId, profile.userId),
        orderBy: [desc(eventTable.startDate)],
      })
    : [];

  // Write to file
  const outputPath = join(process.cwd(), "public/demo-profile.json");
  writeFileSync(
    outputPath,
    JSON.stringify(toDemoJson({ profile, usage, meta, events })),
  );

  console.log(`✅ Demo profile exported to ${outputPath}`);
  console.log(`   Profile: ${profile.tinderId}`);
  console.log(`   Usage records: ${usage.length}`);
  console.log(`   Events: ${events.length}`);
}

exportDemoProfile()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Error exporting demo profile:", error);
    process.exit(1);
  });
