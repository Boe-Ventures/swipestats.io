import { queueUploadJob } from "@/server/services/upload-jobs/queue";
import { syncHingeSubscriptionEvents } from "./hinge-subscription-events";
import {
  fillUserIdentity,
  identityFromHinge,
} from "@/server/services/user-identity.service";
import { hingeCsvUploadMetrics } from "@/lib/hinge/csv-activity";
import { eq, inArray } from "drizzle-orm";
import type {
  AnonymizedHingeDataJSON,
  PromptEntry,
} from "@/lib/interfaces/HingeDataJSON";
import { withTransaction, db } from "@/server/db";
import {
  applyPhotoChoiceInTx,
  deleteBlurredCopies,
  deleteMediaRowsInTx,
} from "@/server/services/profile/blurred-photo.service";
import {
  hingeProfileTable,
  userTable,
  matchTable,
  mediaTable,
  messageTable,
  hingePromptTable,
  hingeInteractionTable,
  profileMetaTable,
  type HingeProfile,
  type HingePromptInsert,
} from "@/server/db/schema";
import { createId } from "@/server/db/utils";
import { fetchVerifiedHingeBlob } from "./hinge-blob.service";
import { archiveHingeUploadInTx } from "./hinge-archive.service";
import { transformHingeJsonToProfile } from "./hinge-transform.service";
import { createHingeMessagesAndMatches } from "./hinge-messages.service";
import { createHingeProfileMeta } from "./hinge-meta.service";
import { filterHingeJsonByConsent } from "@/lib/utils/filterHingePayload";
import {
  parseHingeTimestampToDate,
  tryParseHingeTimestampToDate,
} from "@/lib/hinge/timestamp";
import { transformHingeMediaToDb } from "./hinge-media.service";
import { hingeProfileOwnedBy } from "./hinge-ownership";
import {
  lockHingeProfileUploadsInTx,
  lockHingeProviderMutationsInTx,
} from "./hinge-upload-lock";
import {
  cleanupCommittedTransientUpload,
  lockTransientUploadForMutationInTx,
  markTransientUploadCommittedInTx,
  type TransientUploadBinding,
} from "../transient-upload.service";

/**
 * Result type returned from Hinge profile creation/update operations
 * Contains the profile and metrics for analytics tracking
 */
export type HingeProfileResult = {
  profile: HingeProfile;
  /**
   * True when an additive re-upload added no new activity or media and made no
   * ownership/privacy change. The router uses this to suppress the no-op
   * `hinge_profile_updated` event. Undefined for creates/merges (always real).
   */
  isNoOp?: boolean;
  metrics: {
    processingTimeMs: number;
    matchCount: number | null;
    messageCount: number;
    photoCount: number;
    promptCount: number;
    interactionCount: number;
    hasPhotos: boolean;
    jsonSizeMB: number;
  };
};

/**
 * Get a Hinge profile by hingeId
 */
export async function getHingeProfile(hingeId: string) {
  return db.query.hingeProfileTable.findFirst({
    where: eq(hingeProfileTable.hingeId, hingeId),
  });
}

/**
 * Get a Hinge profile with user information for ownership checks
 */
export async function getHingeProfileWithUser(hingeId: string) {
  return db.query.hingeProfileTable.findFirst({
    where: eq(hingeProfileTable.hingeId, hingeId),
    with: {
      user: {
        columns: {
          isAnonymous: true,
        },
      },
    },
  });
}

/**
 * Create a new Hinge profile from blob storage
 * This is the main orchestrator that coordinates all profile creation steps
 */
export async function createHingeProfile(data: {
  hingeId: string;
  blobUrl: string;
  userId: string;
  timezone?: string;
  country?: string;
  consentPhotos?: boolean;
  consentBlurred?: boolean;
  consentWork?: boolean;
  consumeBlob?: boolean;
  verifiedJson?: AnonymizedHingeDataJSON;
  transientUpload?: TransientUploadBinding;
}): Promise<HingeProfileResult> {
  const startTime = Date.now();

  console.log(`\n🚀 Starting Hinge profile creation for ${data.hingeId}`);
  console.log(`   User ID: ${data.userId}`);
  console.log(`   Timezone: ${data.timezone ?? "not provided"}`);
  console.log(`   Country: ${data.country ?? "not provided"}`);

  // 1. Fetch JSON from blob storage
  const fetchStart = Date.now();
  console.log(`\n📥 [1/6] Fetching Hinge data from blob storage...`);
  const verifiedHingeJson =
    data.verifiedJson ??
    (await fetchVerifiedHingeBlob(data.blobUrl, data.hingeId, {
      consume: data.consumeBlob ?? false,
    }));
  let anonymizedHingeJson = filterHingeJsonByConsent(verifiedHingeJson, {
    sharePhotos: data.consentPhotos ?? true,
    shareWorkInfo: data.consentWork ?? true,
  });
  console.log(`✅ Blob fetched in ${Date.now() - fetchStart}ms`);

  // Log JSON size
  const jsonString = JSON.stringify(anonymizedHingeJson);
  const jsonSizeMB = (jsonString.length / 1024 / 1024).toFixed(2);
  console.log(`   JSON size: ${jsonSizeMB} MB`);

  // 2. Transform JSON data to database format
  const transformStart = Date.now();
  console.log(`\n🔄 [2/6] Transforming profile data...`);
  let profileData = transformHingeJsonToProfile(anonymizedHingeJson, {
    hingeId: data.hingeId,
    userId: data.userId,
    timezone: data.timezone,
    country: data.country,
  });
  console.log(`✅ Profile transformed in ${Date.now() - transformStart}ms`);
  console.log(`   Gender: ${profileData.gender}`);
  console.log(`   Age: ${profileData.ageAtUpload}`);
  console.log(`   Location: ${profileData.country}`);

  // 3. Create interactions, matches, and messages
  const messagesStart = Date.now();
  console.log(`\n💬 [3/6] Processing conversations...`);
  const result = createHingeMessagesAndMatches(
    anonymizedHingeJson.Matches,
    data.hingeId,
  );
  let interactionsInput = result.interactionsInput;
  let matchesInput = result.matchesInput;
  let messagesInput = result.messagesInput;
  console.log(`✅ Processed in ${Date.now() - messagesStart}ms`);

  // 4. Transform prompts
  const promptsStart = Date.now();
  console.log(`\n📝 [4/6] Processing prompts...`);
  let promptsInput = transformHingePromptsForDb(
    anonymizedHingeJson.Prompts ?? [],
    data.hingeId,
  );
  console.log(
    `✅ Processed ${promptsInput.length} prompts in ${Date.now() - promptsStart}ms`,
  );

  // 5. Log photo count
  const photoCount = Array.isArray(anonymizedHingeJson.Media)
    ? anonymizedHingeJson.Media.length
    : 0;
  console.log(`\n📷 [5/6] Photos ready for insert: ${photoCount}`);

  // 6. Execute transaction to insert all data
  const txStart = Date.now();
  console.log(`\n💾 [6/6] Starting database transaction...`);
  const profile = await withTransaction(async (tx) => {
    await lockTransientUploadForMutationInTx(tx, data.transientUpload);
    // Provider lock first, then sorted profile locks everywhere, so the repair
    // job can take provider exclusivity without deadlocking a profile writer.
    await lockHingeProviderMutationsInTx(tx);
    await lockHingeProfileUploadsInTx(tx, [data.hingeId]);
    const archive = await archiveHingeUploadInTx(tx, {
      ...data,
      verifiedJson: verifiedHingeJson,
    });
    anonymizedHingeJson = archive.json;
    if (!data.transientUpload) {
      // Maintenance re-reads the retained source under the mutation locks. All
      // derived rows must use those bytes, not an earlier parsed request value.
      ({ interactionsInput, matchesInput, messagesInput } =
        createHingeMessagesAndMatches(
          anonymizedHingeJson.Matches,
          data.hingeId,
        ));
      promptsInput = transformHingePromptsForDb(
        anonymizedHingeJson.Prompts ?? [],
        data.hingeId,
      );
    }
    profileData = {
      ...transformHingeJsonToProfile(anonymizedHingeJson, {
        hingeId: data.hingeId,
        userId: data.userId,
        timezone: data.timezone,
        country: data.country,
      }),
      archiveConsent: archive.policy,
    };

    // Insert profile
    const profileStart = Date.now();
    const [profile] = await tx
      .insert(hingeProfileTable)
      .values(profileData)
      .returning();
    if (!profile) {
      throw new Error(`Failed to insert Hinge profile ${data.hingeId}.`);
    }
    await fillUserIdentity(tx, profile.userId, identityFromHinge(profile));
    console.log(`   ✓ Profile inserted (${Date.now() - profileStart}ms)`);

    // Insert photos/media (respects consent - Media will be empty array if filtered)
    const mediaInput = transformHingeMediaToDb(
      anonymizedHingeJson.Media ?? [],
      data.hingeId,
      data.userId,
    );
    if (mediaInput.length > 0) {
      const mediaInsertStart = Date.now();
      await tx.insert(mediaTable).values(mediaInput);
      console.log(
        `   ✓ ${mediaInput.length} photos inserted (${Date.now() - mediaInsertStart}ms)`,
      );
      await applyPhotoChoiceInTx(
        tx,
        "hinge",
        data.hingeId,
        data.consentBlurred,
        [],
      );
    } else {
      console.log(`   ✓ No photos to insert (user may not have consented)`);
    }
    await queueUploadJob(tx, "MESSAGES", "hinge", data.hingeId);

    // Bulk insert matches
    if (matchesInput.length > 0) {
      const matchesInsertStart = Date.now();
      const BATCH_SIZE = 500;

      for (let i = 0; i < matchesInput.length; i += BATCH_SIZE) {
        const batch = matchesInput.slice(i, i + BATCH_SIZE);
        await tx.insert(matchTable).values(batch);
        const batchNum = Math.floor(i / BATCH_SIZE) + 1;
        const totalBatches = Math.ceil(matchesInput.length / BATCH_SIZE);
        console.log(
          `   ✓ Batch ${batchNum}/${totalBatches}: ${batch.length} matches inserted`,
        );
      }

      console.log(
        `   ✓ ${matchesInput.length} matches inserted (${Date.now() - matchesInsertStart}ms)`,
      );
    }

    // Bulk insert messages
    if (messagesInput.length > 0) {
      const messagesInsertStart = Date.now();
      const BATCH_SIZE = 1000;

      for (let i = 0; i < messagesInput.length; i += BATCH_SIZE) {
        const batch = messagesInput.slice(i, i + BATCH_SIZE);
        await tx.insert(messageTable).values(batch);
        const batchNum = Math.floor(i / BATCH_SIZE) + 1;
        const totalBatches = Math.ceil(messagesInput.length / BATCH_SIZE);
        console.log(
          `   ✓ Batch ${batchNum}/${totalBatches}: ${batch.length} messages inserted`,
        );
      }

      console.log(
        `   ✓ ${messagesInput.length} messages inserted (${Date.now() - messagesInsertStart}ms)`,
      );
    }

    // Insert prompts
    if (promptsInput.length > 0) {
      const promptsInsertStart = Date.now();
      await tx.insert(hingePromptTable).values(promptsInput);
      console.log(
        `   ✓ ${promptsInput.length} prompts inserted (${Date.now() - promptsInsertStart}ms)`,
      );
    }

    // Insert interactions (likes, rejects, unmatches)
    if (interactionsInput.length > 0) {
      const interactionsInsertStart = Date.now();
      const BATCH_SIZE = 1000;

      for (let i = 0; i < interactionsInput.length; i += BATCH_SIZE) {
        const batch = interactionsInput.slice(i, i + BATCH_SIZE);
        await tx.insert(hingeInteractionTable).values(batch);
        const batchNum = Math.floor(i / BATCH_SIZE) + 1;
        const totalBatches = Math.ceil(interactionsInput.length / BATCH_SIZE);
        console.log(
          `   ✓ Batch ${batchNum}/${totalBatches}: ${batch.length} interactions inserted`,
        );
      }

      console.log(
        `   ✓ ${interactionsInput.length} interactions inserted (${Date.now() - interactionsInsertStart}ms)`,
      );
    }

    // Fetch profile with all related data for meta computation
    const fetchStart = Date.now();
    console.log(`\n📊 Computing profile metadata...`);
    const fullProfile = await tx.query.hingeProfileTable.findFirst({
      where: eq(hingeProfileTable.hingeId, data.hingeId),
      with: {
        matches: {
          with: {
            messages: true,
          },
        },
        interactions: true,
      },
    });
    console.log(
      `   ✓ Profile fetched with relations (${Date.now() - fetchStart}ms)`,
    );

    if (!fullProfile) {
      throw new Error(
        `Failed to fetch profile after creation: ${data.hingeId}`,
      );
    }

    // Compute and insert profile meta
    const metaComputeStart = Date.now();
    const meta = createHingeProfileMeta(fullProfile);
    console.log(`   ✓ Metadata computed (${Date.now() - metaComputeStart}ms)`);

    const metaInsertStart = Date.now();
    await tx.insert(profileMetaTable).values({
      ...meta,
      id: createId("pmeta"),
      tinderProfileId: null,
      hingeProfileId: data.hingeId,
    });
    console.log(`   ✓ Metadata inserted (${Date.now() - metaInsertStart}ms)`);

    await syncHingeSubscriptionEvents(
      tx,
      data.userId,
      anonymizedHingeJson.CsvActivity?.subscriptions,
    );
    await markTransientUploadCommittedInTx(
      tx,
      data.transientUpload,
      data.hingeId,
    );

    return profile;
  });

  console.log(`\n✅ Transaction completed in ${Date.now() - txStart}ms`);
  await cleanupCommittedTransientUpload(data.transientUpload?.id);

  // Compute metrics for analytics
  const totalTime = Date.now() - startTime;
  const mediaInput = transformHingeMediaToDb(
    anonymizedHingeJson.Media ?? [],
    data.hingeId,
    data.userId,
  );

  console.log(`\n🎉 Hinge profile creation complete for ${data.hingeId}`);
  console.log(
    `⏱️  Total time: ${totalTime}ms (${(totalTime / 1000).toFixed(2)}s)`,
  );
  console.log(`────────────────────────────────────────\n`);

  return {
    profile,
    metrics: {
      processingTimeMs: totalTime,
      matchCount: matchesInput.length,
      messageCount: messagesInput.length,
      photoCount: mediaInput.length,
      promptCount: promptsInput.length,
      interactionCount: interactionsInput.length,
      hasPhotos: mediaInput.length > 0,
      jsonSizeMB: parseFloat(jsonSizeMB),
      ...hingeCsvUploadMetrics(anonymizedHingeJson.CsvActivity),
    },
  };
}

/**
 * Update an existing Hinge profile from blob storage
 * Replaces all profile data including photos, matches, messages, prompts, and interactions
 */
export async function updateHingeProfile(data: {
  hingeId: string;
  blobUrl: string;
  userId: string;
  timezone?: string;
  country?: string;
  consumeBlob?: boolean;
  verifiedJson?: AnonymizedHingeDataJSON;
  consentPhotos?: boolean;
  consentBlurred?: boolean;
  consentWork?: boolean;
  requireAnonymousOwner?: boolean;
  transientUpload?: TransientUploadBinding;
}): Promise<HingeProfileResult> {
  const startTime = Date.now();

  console.log(`\n🔄 Starting Hinge profile update for ${data.hingeId}`);
  console.log(`   User ID: ${data.userId}`);

  // Fetch JSON from blob storage
  const fetchStart = Date.now();
  console.log(`\n📥 Fetching Hinge data from blob storage...`);
  const verifiedHingeJson =
    data.verifiedJson ??
    (await fetchVerifiedHingeBlob(data.blobUrl, data.hingeId, {
      consume: data.consumeBlob ?? false,
    }));
  let anonymizedHingeJson = filterHingeJsonByConsent(verifiedHingeJson, {
    sharePhotos: data.consentPhotos ?? true,
    shareWorkInfo: data.consentWork ?? true,
  });
  console.log(`✅ Blob fetched in ${Date.now() - fetchStart}ms`);

  // Log JSON size
  const jsonString = JSON.stringify(anonymizedHingeJson);
  const jsonSizeMB = (jsonString.length / 1024 / 1024).toFixed(2);

  // 1. Transform JSON data to database format
  const transformStart = Date.now();
  console.log(`\n🔄 [1/5] Transforming profile data...`);
  let profileData = transformHingeJsonToProfile(anonymizedHingeJson, {
    hingeId: data.hingeId,
    userId: data.userId,
    timezone: data.timezone,
    country: data.country,
  });
  console.log(`✅ Profile transformed in ${Date.now() - transformStart}ms`);

  // 2. Create interactions, matches, and messages
  const messagesStart = Date.now();
  console.log(`\n💬 [2/5] Processing conversations...`);
  const result = createHingeMessagesAndMatches(
    anonymizedHingeJson.Matches,
    data.hingeId,
  );
  let interactionsInput = result.interactionsInput;
  let matchesInput = result.matchesInput;
  let messagesInput = result.messagesInput;
  console.log(`✅ Processed in ${Date.now() - messagesStart}ms`);

  // 3. Transform prompts
  const promptsStart = Date.now();
  console.log(`\n📝 [3/5] Processing prompts...`);
  let promptsInput = transformHingePromptsForDb(
    anonymizedHingeJson.Prompts ?? [],
    data.hingeId,
  );
  console.log(
    `✅ Processed ${promptsInput.length} prompts in ${Date.now() - promptsStart}ms`,
  );

  // 4. Log photo count
  const photoCount = Array.isArray(anonymizedHingeJson.Media)
    ? anonymizedHingeJson.Media.length
    : 0;
  console.log(`\n📷 [4/5] Photos ready for insert: ${photoCount}`);

  // 5. Execute transaction to update all data
  const txStart = Date.now();
  console.log(`\n💾 [5/5] Starting database transaction...`);
  const orphanedCopies: string[] = [];
  const profile = await withTransaction(async (tx) => {
    await lockTransientUploadForMutationInTx(tx, data.transientUpload);
    await lockHingeProviderMutationsInTx(tx);
    await lockHingeProfileUploadsInTx(tx, [data.hingeId]);
    const ownedProfile = await tx.query.hingeProfileTable.findFirst({
      where: hingeProfileOwnedBy(data.hingeId, data.userId),
      columns: { hingeId: true },
    });
    if (!ownedProfile) {
      throw new Error(
        `Failed to replace Hinge profile ${data.hingeId}: ownership changed before processing.`,
      );
    }
    if (data.requireAnonymousOwner) {
      const owner = await tx.query.userTable.findFirst({
        where: eq(userTable.id, data.userId),
        columns: { isAnonymous: true },
      });
      if (owner?.isAnonymous !== true) {
        throw new Error(
          "Guest account changed before replacement. Refresh and try again.",
        );
      }
    }
    const archive = await archiveHingeUploadInTx(tx, {
      ...data,
      verifiedJson: verifiedHingeJson,
    });
    anonymizedHingeJson = archive.json;
    if (!data.transientUpload) {
      // Maintenance re-reads the retained source under the mutation locks. All
      // derived rows must use those bytes, not an earlier parsed request value.
      ({ interactionsInput, matchesInput, messagesInput } =
        createHingeMessagesAndMatches(
          anonymizedHingeJson.Matches,
          data.hingeId,
        ));
      promptsInput = transformHingePromptsForDb(
        anonymizedHingeJson.Prompts ?? [],
        data.hingeId,
      );
    }
    profileData = {
      ...transformHingeJsonToProfile(anonymizedHingeJson, {
        hingeId: data.hingeId,
        userId: data.userId,
        timezone: data.timezone,
        country: data.country,
      }),
      archiveConsent: archive.policy,
    };
    // Delete old related data
    console.log(
      `   ✓ Deleting old matches, messages, prompts, interactions, photos, and metadata...`,
    );
    const deleteStart = Date.now();

    // message.match_id is not cascading. Include historical rows whose direct
    // profile pointer is absent but whose match belongs to this profile.
    // Two deletes, because one with OR reads the whole message table.
    await tx
      .delete(messageTable)
      .where(eq(messageTable.hingeProfileId, data.hingeId));
    await tx
      .delete(messageTable)
      .where(
        inArray(
          messageTable.matchId,
          tx
            .select({ id: matchTable.id })
            .from(matchTable)
            .where(eq(matchTable.hingeProfileId, data.hingeId)),
        ),
      );
    await tx
      .delete(matchTable)
      .where(eq(matchTable.hingeProfileId, data.hingeId));
    await tx
      .delete(hingePromptTable)
      .where(eq(hingePromptTable.hingeProfileId, data.hingeId));
    await tx
      .delete(hingeInteractionTable)
      .where(eq(hingeInteractionTable.hingeProfileId, data.hingeId));
    await deleteMediaRowsInTx(
      tx,
      eq(mediaTable.hingeProfileId, data.hingeId),
      orphanedCopies,
    );
    await tx
      .delete(profileMetaTable)
      .where(eq(profileMetaTable.hingeProfileId, data.hingeId));

    console.log(`   ✓ Old data deleted (${Date.now() - deleteStart}ms)`);

    // Update profile
    const profileStart = Date.now();
    const [profile] = await tx
      .update(hingeProfileTable)
      .set({
        ...profileData,
        csvActivity: anonymizedHingeJson.CsvActivity ?? null,
        updatedAt: new Date(),
      })
      .where(hingeProfileOwnedBy(data.hingeId, data.userId))
      .returning();
    if (!profile) {
      throw new Error(
        `Failed to replace Hinge profile ${data.hingeId}: ownership changed before processing.`,
      );
    }
    console.log(`   ✓ Profile updated (${Date.now() - profileStart}ms)`);

    // Insert photos/media (respects consent - Media will be empty array if filtered)
    const mediaInput = transformHingeMediaToDb(
      anonymizedHingeJson.Media ?? [],
      data.hingeId,
      data.userId,
    );
    if (mediaInput.length > 0) {
      const mediaInsertStart = Date.now();
      await tx.insert(mediaTable).values(mediaInput);
      console.log(
        `   ✓ ${mediaInput.length} photos inserted (${Date.now() - mediaInsertStart}ms)`,
      );
      await applyPhotoChoiceInTx(
        tx,
        "hinge",
        data.hingeId,
        data.consentBlurred,
        orphanedCopies,
      );
    } else {
      console.log(`   ✓ No photos to insert (user may not have consented)`);
    }
    await queueUploadJob(tx, "MESSAGES", "hinge", data.hingeId);

    // Bulk insert matches
    if (matchesInput.length > 0) {
      const matchesInsertStart = Date.now();
      const BATCH_SIZE = 500;

      for (let i = 0; i < matchesInput.length; i += BATCH_SIZE) {
        const batch = matchesInput.slice(i, i + BATCH_SIZE);
        await tx.insert(matchTable).values(batch);
        const batchNum = Math.floor(i / BATCH_SIZE) + 1;
        const totalBatches = Math.ceil(matchesInput.length / BATCH_SIZE);
        console.log(
          `   ✓ Batch ${batchNum}/${totalBatches}: ${batch.length} matches inserted`,
        );
      }

      console.log(
        `   ✓ ${matchesInput.length} matches inserted (${Date.now() - matchesInsertStart}ms)`,
      );
    }

    // Bulk insert messages
    if (messagesInput.length > 0) {
      const messagesInsertStart = Date.now();
      const BATCH_SIZE = 1000;

      for (let i = 0; i < messagesInput.length; i += BATCH_SIZE) {
        const batch = messagesInput.slice(i, i + BATCH_SIZE);
        await tx.insert(messageTable).values(batch);
        const batchNum = Math.floor(i / BATCH_SIZE) + 1;
        const totalBatches = Math.ceil(messagesInput.length / BATCH_SIZE);
        console.log(
          `   ✓ Batch ${batchNum}/${totalBatches}: ${batch.length} messages inserted`,
        );
      }

      console.log(
        `   ✓ ${messagesInput.length} messages inserted (${Date.now() - messagesInsertStart}ms)`,
      );
    }

    // Insert prompts
    if (promptsInput.length > 0) {
      const promptsInsertStart = Date.now();
      await tx.insert(hingePromptTable).values(promptsInput);
      console.log(
        `   ✓ ${promptsInput.length} prompts inserted (${Date.now() - promptsInsertStart}ms)`,
      );
    }

    // Insert interactions
    if (interactionsInput.length > 0) {
      const interactionsInsertStart = Date.now();
      const BATCH_SIZE = 1000;

      for (let i = 0; i < interactionsInput.length; i += BATCH_SIZE) {
        const batch = interactionsInput.slice(i, i + BATCH_SIZE);
        await tx.insert(hingeInteractionTable).values(batch);
        const batchNum = Math.floor(i / BATCH_SIZE) + 1;
        const totalBatches = Math.ceil(interactionsInput.length / BATCH_SIZE);
        console.log(
          `   ✓ Batch ${batchNum}/${totalBatches}: ${batch.length} interactions inserted`,
        );
      }

      console.log(
        `   ✓ ${interactionsInput.length} interactions inserted (${Date.now() - interactionsInsertStart}ms)`,
      );
    }

    // Fetch profile with all related data for meta computation
    const fetchStart = Date.now();
    console.log(`\n📊 Computing profile metadata...`);
    const fullProfile = await tx.query.hingeProfileTable.findFirst({
      where: eq(hingeProfileTable.hingeId, data.hingeId),
      with: {
        matches: {
          with: {
            messages: true,
          },
        },
        interactions: true,
      },
    });
    console.log(
      `   ✓ Profile fetched with relations (${Date.now() - fetchStart}ms)`,
    );

    if (!fullProfile) {
      throw new Error(`Failed to fetch profile after update: ${data.hingeId}`);
    }

    // Compute and insert profile meta
    const metaComputeStart = Date.now();
    const meta = createHingeProfileMeta(fullProfile);
    console.log(`   ✓ Metadata computed (${Date.now() - metaComputeStart}ms)`);

    const metaInsertStart = Date.now();
    await tx.insert(profileMetaTable).values({
      ...meta,
      id: createId("pmeta"),
      tinderProfileId: null,
      hingeProfileId: data.hingeId,
    });
    console.log(`   ✓ Metadata inserted (${Date.now() - metaInsertStart}ms)`);

    await syncHingeSubscriptionEvents(
      tx,
      data.userId,
      anonymizedHingeJson.CsvActivity?.subscriptions,
    );
    await markTransientUploadCommittedInTx(
      tx,
      data.transientUpload,
      data.hingeId,
    );
    return profile;
  });
  await deleteBlurredCopies(orphanedCopies);
  await cleanupCommittedTransientUpload(data.transientUpload?.id);

  console.log(`\n✅ Transaction completed in ${Date.now() - txStart}ms`);

  // Compute metrics for analytics
  const totalTime = Date.now() - startTime;
  const mediaInput = transformHingeMediaToDb(
    anonymizedHingeJson.Media ?? [],
    data.hingeId,
    data.userId,
  );

  console.log(`\n🎉 Hinge profile update complete for ${data.hingeId}`);
  console.log(
    `⏱️  Total time: ${totalTime}ms (${(totalTime / 1000).toFixed(2)}s)`,
  );
  console.log(`────────────────────────────────────────\n`);

  return {
    profile,
    metrics: {
      processingTimeMs: totalTime,
      matchCount: matchesInput.length,
      messageCount: messagesInput.length,
      photoCount: mediaInput.length,
      promptCount: promptsInput.length,
      interactionCount: interactionsInput.length,
      hasPhotos: mediaInput.length > 0,
      jsonSizeMB: parseFloat(jsonSizeMB),
      ...hingeCsvUploadMetrics(anonymizedHingeJson.CsvActivity),
    },
  };
}

/**
 * Transform Hinge prompt entries to database insert format.
 * Preserve prompt answers even when Hinge omits the human-readable question.
 */
export function transformHingePromptsForDb(
  prompts: PromptEntry[],
  hingeProfileId: string,
): HingePromptInsert[] {
  return prompts
    .filter((prompt) => {
      if (!prompt.type) return false;
      const created = prompt.created
        ? tryParseHingeTimestampToDate(prompt.created)
        : null;
      const updated = prompt.user_updated
        ? tryParseHingeTimestampToDate(prompt.user_updated)
        : null;
      if (!created) return false;
      if (!updated) return false;
      return true;
    })
    .map((prompt) => ({
      id: createId("hpr"),
      type: prompt.type,
      providerPromptId: prompt.id,
      prompt: prompt.prompt ?? null,
      answerText: prompt.text ?? null,
      answerOptions: prompt.options ? prompt.options.join(", ") : null,
      createdPromptAt: parseHingeTimestampToDate(
        prompt.created,
        "Hinge prompt creation timestamp",
      ),
      updatedPromptAt: parseHingeTimestampToDate(
        prompt.user_updated,
        "Hinge prompt update timestamp",
      ),
      hingeProfileId: hingeProfileId,
    }));
}
