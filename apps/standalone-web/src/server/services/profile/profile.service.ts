import { and, eq } from "drizzle-orm";
import {
  fillUserIdentity,
  identityFromTinder,
} from "@/server/services/user-identity.service";

import type {
  AnonymizedTinderDataJSON,
  AnonymizedTinderPhoto,
  TinderPhotoData,
} from "@/lib/interfaces/TinderDataJSON";
import { assertTinderProfileIdMatchesExport } from "@/lib/upload/tinder-profile-id";
import { withTransaction, db } from "@/server/db";
import { isPrivateBlobUrl } from "@/server/services/blob.service";
import {
  applyPhotoChoiceInTx,
  blurredCopyFields,
  deleteBlurredCopies,
  deleteMediaRowsInTx,
  uploadedOriginalFields,
} from "@/server/services/profile/blurred-photo.service";
import { insertedRow } from "@/server/db/returning";
import {
  accountTable,
  purchaseTable,
  aiOutputTable,
  jobTable,
  matchTable,
  mediaTable,
  messageTable,
  originalAnonymizedFileTable,
  profileMetaTable,
  schoolTable,
  tinderProfileTable,
  tinderUsageTable,
  userTable,
  type TinderProfile,
  type MediaInsert,
} from "@/server/db/schema";
import { createId } from "@/server/db/utils";
import { computeProfileMeta } from "./meta.service";
import { createMessagesAndMatches } from "./messages.service";
import { transformTinderJsonToProfile } from "./transform.service";
import {
  assertTinderDataMatchesConsent,
  loadVerifiedAnonymizedTinderData,
  tinderBirthDatesMatch,
  tinderCreateDatesMatch,
} from "./validation.service";
import { createUsageRecords } from "./usage.service";
import {
  lockTinderProfileUploadInTx,
  lockTinderProviderMutationsInTx,
} from "./upload-lock";
import {
  purgeTinderSwipeRankProfilesInTx,
  transferTinderSwipeRankOwnershipInTx,
} from "../swipe-rank/lifecycle.service";
import { invalidatePublicSwipeRankCache } from "../swipe-rank/public-cache";
import {
  lockTransientUploadForMutationInTx,
  markTransientUploadCommittedInTx,
  type TransientUploadBinding,
} from "../transient-upload.service";

import { resolveTinderUploadTarget } from "./tinder-upload-target";

/**
 * Result type returned from Tinder profile creation/update operations
 * Contains the profile and metrics for analytics tracking
 */
export type TinderProfileResult = {
  profile: TinderProfile;
  /**
   * True when an additive re-upload added no new matches or messages - i.e. the
   * same export uploaded again. The router uses this to suppress the no-op
   * `tinder_profile_updated` event. Undefined for creates/merges (always real).
   */
  isNoOp?: boolean;
  metrics: {
    processingTimeMs: number;
    matchCount: number;
    messageCount: number;
    photoCount: number;
    usageDays: number;
    hasPhotos: boolean;
    jsonSizeMB: number;
  };
};

/**
 * Get a Tinder profile by tinderId
 */
export async function getTinderProfile(
  tinderId: string,
): Promise<TinderProfile | null> {
  const result = await db.query.tinderProfileTable.findFirst({
    where: eq(tinderProfileTable.tinderId, tinderId),
  });
  return result ?? null;
}

/**
 * Get a Tinder profile with user information by tinderId
 * Used to check ownership and anonymous status
 */
export async function getTinderProfileWithUser(tinderId: string): Promise<
  | (TinderProfile & {
      user: { id: string; isAnonymous: boolean | null } | null;
    })
  | null
> {
  const result = await db.query.tinderProfileTable.findFirst({
    where: eq(tinderProfileTable.tinderId, tinderId),
    with: {
      user: {
        columns: {
          id: true,
          isAnonymous: true,
        },
      },
    },
  });
  return result ?? null;
}

/**
 * Transfer ownership of a Tinder profile from one user to another
 * This is used when an anonymous user's profile is claimed by another user
 * Only works if the old user is anonymous (safety check)
 */
export async function transferProfileOwnership(
  tinderId: string,
  oldUserId: string,
  newUserId: string,
): Promise<void> {
  console.log(`\n🔄 Transferring profile ownership: ${tinderId}`);
  console.log(`   From user: ${oldUserId}`);
  console.log(`   To user: ${newUserId}`);

  await withTransaction(async (tx) => {
    await lockTinderProviderMutationsInTx(tx);
    await lockTinderProfileUploadInTx(tx, tinderId);
    // Verify old user is anonymous (safety check)
    const oldUser = await tx.query.userTable.findFirst({
      where: eq(userTable.id, oldUserId),
    });

    if (!oldUser?.isAnonymous) {
      throw new Error(
        `Cannot transfer profile: old user ${oldUserId} is not anonymous`,
      );
    }

    // Transfer profile ownership
    const transferredProfiles = await tx
      .update(tinderProfileTable)
      .set({ userId: newUserId })
      .where(
        and(
          eq(tinderProfileTable.tinderId, tinderId),
          eq(tinderProfileTable.userId, oldUserId),
        ),
      )
      .returning({ tinderId: tinderProfileTable.tinderId });

    if (transferredProfiles.length !== 1) {
      throw new Error(
        `Cannot transfer profile ${tinderId}: it is no longer owned by anonymous user ${oldUserId}`,
      );
    }

    await transferTinderSwipeRankOwnershipInTx(tx, {
      providerProfileId: tinderId,
      fromUserId: oldUserId,
      toUserId: newUserId,
    });

    console.log(`   ✓ Profile ownership transferred`);

    // The table has no profile ID, but the one-profile-per-provider invariant
    // lets us safely transfer this account's Tinder references. Never move
    // Hinge/Raya uploads when only the Tinder profile was claimed.
    const originalFiles = await tx.query.originalAnonymizedFileTable.findMany({
      where: and(
        eq(originalAnonymizedFileTable.userId, oldUserId),
        eq(originalAnonymizedFileTable.dataProvider, "TINDER"),
      ),
    });

    if (originalFiles.length > 0) {
      await tx
        .update(originalAnonymizedFileTable)
        .set({ userId: newUserId })
        .where(
          and(
            eq(originalAnonymizedFileTable.userId, oldUserId),
            eq(originalAnonymizedFileTable.dataProvider, "TINDER"),
          ),
        );

      console.log(`   ✓ Transferred ${originalFiles.length} original file(s)`);
    }

    // Keep the guest account: other providers, billing and history remain its own.
  });

  console.log(`✅ Profile ownership transfer complete`);
}

/**
 * Transform Tinder photos to database media insert format
 * Handles both old format (string URLs) and allowlisted photo objects.
 */
export function transformTinderPhotosToMedia(
  photos: string[] | TinderPhotoData[],
  tinderProfileId: string,
  userId: string,
): MediaInsert[] {
  if (!Array.isArray(photos)) return [];

  return photos.flatMap((photo, position) => {
    const media: AnonymizedTinderPhoto =
      typeof photo === "string" ? { type: "photo", url: photo } : photo;
    // A file name from the export is not a photo we can show.
    if (!/^https?:\/\//.test(media.url)) return [];
    const original = uploadedOriginalFields(media.url, userId);
    // A private file that isn't this user's own.
    if (isPrivateBlobUrl(media.url) && !original.privateOriginalUrl) return [];
    return {
      id: createId("media"),
      type: media.type || "photo",
      url: media.url,
      prompt: media.prompt_text || null,
      caption: null,
      position,
      fromSoMe: null,
      tinderProfileId,
      hingeProfileId: null,
      ...original,
      ...blurredCopyFields(media, userId),
    };
  });
}

/**
 * Create a new Tinder profile from blob storage
 * This is the main orchestrator that coordinates all profile creation steps
 */
export async function createTinderProfile(data: {
  tinderId: string;
  blobUrl: string;
  userId: string;
  timezone?: string;
  country?: string;
  consentPhotos?: boolean;
  consentBlurred?: boolean;
  consentWork?: boolean;
  consumeBlob?: boolean;
  verifiedTinderId?: string;
  verifiedTinderJson?: AnonymizedTinderDataJSON;
  transientUpload?: TransientUploadBinding;
}): Promise<TinderProfileResult> {
  const startTime = Date.now();

  console.log(`\n🚀 Starting profile creation for ${data.tinderId}`);
  console.log(`   User ID: ${data.userId}`);
  console.log(`   Timezone: ${data.timezone ?? "not provided"}`);
  console.log(`   Country: ${data.country ?? "not provided"}`);

  // 1. Fetch JSON from blob storage
  const fetchStart = Date.now();
  console.log(`\n📥 [1/6] Fetching Tinder data from blob storage...`);
  const anonymizedTinderJson =
    data.verifiedTinderJson ??
    (await loadVerifiedAnonymizedTinderData(
      data.blobUrl,
      data.verifiedTinderId ?? data.tinderId,
      {
        photos: data.consentPhotos ?? true,
        work: data.consentWork ?? true,
      },
      { consume: data.consumeBlob ?? false },
    ));
  await assertTinderProfileIdMatchesExport(
    data.verifiedTinderId ?? data.tinderId,
    anonymizedTinderJson,
  );
  assertTinderDataMatchesConsent(anonymizedTinderJson, {
    photos: data.consentPhotos ?? true,
    work: data.consentWork ?? true,
  });
  const target = await resolveTinderUploadTarget({
    userId: data.userId,
    birthDate: anonymizedTinderJson.User.birth_date,
    createDate: anonymizedTinderJson.User.create_date,
  });
  if (data.verifiedTinderId && data.tinderId !== target.tinderId) {
    throw new Error(
      "Tinder create target does not match the authenticated owner and export.",
    );
  }
  // Legacy internal callers supply the export ID; new rows are always scoped.
  data = { ...data, tinderId: target.tinderId };
  console.log(`✅ Blob fetched in ${Date.now() - fetchStart}ms`);

  // Log JSON size
  const jsonString = JSON.stringify(anonymizedTinderJson);
  const jsonSizeMB = (
    Buffer.byteLength(jsonString, "utf8") /
    1024 /
    1024
  ).toFixed(2);
  console.log(`   JSON size: ${jsonSizeMB} MB`);

  // 2. Transform JSON data to database format
  const transformStart = Date.now();
  console.log(`\n🔄 [2/6] Transforming profile data...`);
  const profileData = transformTinderJsonToProfile(anonymizedTinderJson, {
    tinderId: data.tinderId,
    userId: data.userId,
    timezone: data.timezone,
    country: data.country,
  });
  console.log(`✅ Profile transformed in ${Date.now() - transformStart}ms`);
  console.log(`   Gender: ${profileData.gender}`);
  console.log(`   Age: ${profileData.ageAtUpload}`);
  console.log(`   Location: ${profileData.city}, ${profileData.region}`);
  console.log(
    `   Period: ${profileData.firstDayOnApp.toISOString().split("T")[0]} to ${profileData.lastDayOnApp.toISOString().split("T")[0]} (${profileData.daysInProfilePeriod} days)`,
  );

  // 3. Create usage records
  const usageStart = Date.now();
  console.log(`\n📊 [3/6] Creating usage records...`);
  const userBirthDate = new Date(anonymizedTinderJson.User.birth_date);
  const usageData = createUsageRecords(
    anonymizedTinderJson,
    data.tinderId,
    userBirthDate,
  );
  console.log(
    `✅ Created ${usageData.length} usage records in ${Date.now() - usageStart}ms`,
  );

  // 4. Create messages and matches
  const messagesStart = Date.now();
  console.log(`\n💬 [4/6] Processing messages and matches...`);
  const result = createMessagesAndMatches(
    anonymizedTinderJson.Messages,
    data.tinderId,
  );
  const matchesInput = result.matchesInput;
  const messagesInput = result.messagesInput;
  console.log(`✅ Processed in ${Date.now() - messagesStart}ms`);
  console.log(`   Matches: ${matchesInput.length}`);
  console.log(`   Messages: ${messagesInput.length}`);

  // 5. Log photo count
  const photoCount = Array.isArray(anonymizedTinderJson.Photos)
    ? anonymizedTinderJson.Photos.length
    : 0;
  console.log(`\n📷 [5/6] Photos ready for insert: ${photoCount}`);

  // 6. Execute transaction to insert all data
  const txStart = Date.now();
  console.log(`\n💾 [6/6] Starting database transaction...`);
  const profile = await withTransaction(async (tx) => {
    await lockTinderProviderMutationsInTx(tx);
    await lockTransientUploadForMutationInTx(tx, data.transientUpload);
    await lockTinderProfileUploadInTx(tx, data.tinderId);
    // Insert original file reference (blob URL only - no raw JSON)
    const fileStart = Date.now();
    const fileId = createId("oaf");
    await tx.insert(originalAnonymizedFileTable).values({
      id: fileId,
      dataProvider: "TINDER",
      swipestatsVersion: "SWIPESTATS_4",
      file: null, // No longer storing raw JSON
      blobUrl: data.blobUrl,
      userId: data.userId,
    });
    console.log(
      `   ✓ Original file reference stored (${Date.now() - fileStart}ms, ID: ${fileId})`,
    );

    // Insert profile
    const profileStart = Date.now();
    const profile = insertedRow(
      await tx.insert(tinderProfileTable).values(profileData).returning(),
    );
    await fillUserIdentity(tx, profile.userId, identityFromTinder(profile));
    console.log(`   ✓ Profile inserted (${Date.now() - profileStart}ms)`);

    // Insert photos/media (respects consent - Photos will be empty array if filtered)
    const photosInput = transformTinderPhotosToMedia(
      anonymizedTinderJson.Photos,
      data.tinderId,
      data.userId,
    );
    if (photosInput.length > 0) {
      const photosInsertStart = Date.now();
      await tx.insert(mediaTable).values(photosInput);
      console.log(
        `   ✓ ${photosInput.length} photos inserted (${Date.now() - photosInsertStart}ms)`,
      );
      await applyPhotoChoiceInTx(
        tx,
        "tinder",
        data.tinderId,
        data.consentBlurred,
        [],
      );
    } else {
      console.log(`   ✓ No photos to insert (user may not have consented)`);
    }

    // Bulk insert usage in batches (prevents timeout on large datasets)
    if (usageData.length > 0) {
      const usageInsertStart = Date.now();
      const BATCH_SIZE = 500; // Insert 500 records at a time

      for (let i = 0; i < usageData.length; i += BATCH_SIZE) {
        const batch = usageData.slice(i, i + BATCH_SIZE);
        await tx.insert(tinderUsageTable).values(batch);
        const batchNum = Math.floor(i / BATCH_SIZE) + 1;
        const totalBatches = Math.ceil(usageData.length / BATCH_SIZE);
        console.log(
          `   ✓ Batch ${batchNum}/${totalBatches}: ${batch.length} records inserted`,
        );
      }

      console.log(
        `   ✓ ${usageData.length} usage records inserted (${Date.now() - usageInsertStart}ms)`,
      );
    }

    // Bulk insert matches in batches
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

    // Bulk insert messages in batches
    if (messagesInput.length > 0) {
      const messagesInsertStart = Date.now();
      const BATCH_SIZE = 1000; // Messages can be batched more aggressively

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

    // Fetch profile with all related data for meta computation
    const fetchStart = Date.now();
    console.log(`\n📊 Computing profile metadata...`);
    const fullProfile = await tx.query.tinderProfileTable.findFirst({
      where: eq(tinderProfileTable.tinderId, data.tinderId),
      with: {
        usage: true,
        matches: {
          with: {
            messages: true,
          },
        },
      },
    });
    console.log(
      `   ✓ Profile fetched with relations (${Date.now() - fetchStart}ms)`,
    );

    if (!fullProfile) {
      throw new Error(
        `Failed to fetch profile after creation: ${data.tinderId}`,
      );
    }

    // Compute and insert profile meta (simplified schema)
    const metaComputeStart = Date.now();
    const profileMeta = computeProfileMeta(fullProfile);
    console.log(`   ✓ Metadata computed (${Date.now() - metaComputeStart}ms)`);

    const metaInsertStart = Date.now();
    await tx.insert(profileMetaTable).values({
      ...profileMeta,
      id: createId("pmeta"),
      tinderProfileId: data.tinderId,
      hingeProfileId: null,
    });
    console.log(
      `   ✓ Profile meta inserted (${Date.now() - metaInsertStart}ms)`,
    );

    await markTransientUploadCommittedInTx(
      tx,
      data.transientUpload,
      data.tinderId,
    );
    return profile;
  });

  console.log(`\n✅ Transaction completed in ${Date.now() - txStart}ms`);

  // Compute metrics for analytics
  const totalTime = Date.now() - startTime;
  const photosInput = transformTinderPhotosToMedia(
    anonymizedTinderJson.Photos,
    data.tinderId,
    data.userId,
  );

  console.log(`\n🎉 Profile creation complete for ${data.tinderId}`);
  console.log(
    `⏱️  Total time: ${totalTime}ms (${(totalTime / 1000).toFixed(2)}s)`,
  );
  console.log(`────────────────────────────────────────\n`);

  // Use Usage.matches (daily aggregates) for match count - this is the
  // authoritative source. Messages.length only counts conversation records,
  // which can be 0 even when the user has matches (e.g. unmatched before messaging).
  const usageMatchTotal = Object.values(
    anonymizedTinderJson.Usage.matches ?? {},
  ).reduce((sum, v) => sum + v, 0);

  return {
    profile,
    metrics: {
      processingTimeMs: totalTime,
      matchCount: usageMatchTotal,
      messageCount: messagesInput.length,
      photoCount: photosInput.length,
      usageDays: usageData.length,
      hasPhotos: photosInput.length > 0,
      jsonSizeMB: parseFloat(jsonSizeMB),
    },
  };
}

/**
 * Admin function to completely reset/delete a Tinder profile
 * Removes all profile data including usage, matches, messages, photos, and metadata
 * Useful for testing or when user explicitly wants a clean slate
 *
 * @param tinderId - The Tinder profile ID to reset
 */
/**
 * Replace the derived Tinder records for a repeat export of the same account,
 * or, with `startOver`, for whatever file the owner chose to start over with. Each accepted source Blob remains attached
 * to the user in original_anonymized_file, while the analytical projection is
 * rebuilt from the newest complete export.
 */
export async function replaceTinderProfileRevision(data: {
  tinderId: string;
  reclaimFromGuestId?: string;
  startOver?: boolean;
  blobUrl: string;
  userId: string;
  timezone?: string;
  country?: string;
  consentPhotos?: boolean;
  consentBlurred?: boolean;
  consentWork?: boolean;
  verifiedTinderJson?: AnonymizedTinderDataJSON;
  verifiedTinderId?: string;
  transientUpload?: TransientUploadBinding;
}): Promise<TinderProfileResult> {
  const startTime = Date.now();
  const anonymizedTinderJson =
    data.verifiedTinderJson ??
    (await loadVerifiedAnonymizedTinderData(
      data.blobUrl,
      data.verifiedTinderId ?? data.tinderId,
      {
        photos: data.consentPhotos ?? true,
        work: data.consentWork ?? true,
      },
      { consume: false },
    ));

  if (data.verifiedTinderJson) {
    await assertTinderProfileIdMatchesExport(
      data.verifiedTinderId ?? data.tinderId,
      anonymizedTinderJson,
    );
    assertTinderDataMatchesConsent(anonymizedTinderJson, {
      photos: data.consentPhotos ?? true,
      work: data.consentWork ?? true,
    });
  }

  const profileData = transformTinderJsonToProfile(anonymizedTinderJson, {
    tinderId: data.tinderId,
    userId: data.userId,
    timezone: data.timezone,
    country: data.country,
  });
  const birthDate = new Date(anonymizedTinderJson.User.birth_date);
  const usage = createUsageRecords(
    anonymizedTinderJson,
    data.tinderId,
    birthDate,
  );
  const { matchesInput, messagesInput } = createMessagesAndMatches(
    anonymizedTinderJson.Messages,
    data.tinderId,
  );
  const media = transformTinderPhotosToMedia(
    anonymizedTinderJson.Photos,
    data.tinderId,
    data.userId,
  );

  const orphanedCopies: string[] = [];
  const result = await withTransaction(async (tx) => {
    await lockTinderProviderMutationsInTx(tx);
    await lockTransientUploadForMutationInTx(tx, data.transientUpload);
    await lockTinderProfileUploadInTx(tx, data.tinderId);

    if (data.reclaimFromGuestId) {
      // The owner permits export-based recovery for guests, never registered
      // accounts. Verify again inside the same transaction as the import.
      const [source] = await tx
        .select()
        .from(userTable)
        .where(eq(userTable.id, data.reclaimFromGuestId))
        .for("update");
      const destination = await tx.query.userTable.findFirst({
        where: eq(userTable.id, data.userId),
      });
      const linkedAccount = await tx.query.accountTable.findFirst({
        where: eq(accountTable.userId, data.reclaimFromGuestId),
      });
      const purchase = await tx.query.purchaseTable.findFirst({
        where: eq(purchaseTable.userId, data.reclaimFromGuestId),
      });
      const artifact = await tx.query.aiOutputTable.findFirst({
        where: eq(aiOutputTable.tinderProfileId, data.tinderId),
      });
      if (
        source?.isAnonymous !== true ||
        source.emailVerified ||
        linkedAccount ||
        destination?.isAnonymous !== false ||
        source.swipestatsTier !== "FREE" ||
        source.isLifetime ||
        source.subscriptionProviderId ||
        source.subscriptionCurrentPeriodEnd ||
        purchase ||
        artifact
      ) {
        throw new Error(
          "This profile needs support-assisted recovery; neither account has been changed.",
        );
      }
      const [claimed] = await tx
        .update(tinderProfileTable)
        .set({ userId: data.userId })
        .where(
          and(
            eq(tinderProfileTable.tinderId, data.tinderId),
            eq(tinderProfileTable.userId, data.reclaimFromGuestId),
          ),
        )
        .returning();
      if (!claimed)
        throw new Error("Guest profile ownership changed. Please retry.");
      await tx
        .update(originalAnonymizedFileTable)
        .set({ userId: data.userId })
        .where(
          and(
            eq(originalAnonymizedFileTable.userId, data.reclaimFromGuestId),
            eq(originalAnonymizedFileTable.dataProvider, "TINDER"),
          ),
        );
      await transferTinderSwipeRankOwnershipInTx(tx, {
        providerProfileId: data.tinderId,
        fromUserId: data.reclaimFromGuestId,
        toUserId: data.userId,
      });
      // Never delete the guest or move unrelated providers, preferences or billing.
    }

    const existing = await tx.query.tinderProfileTable.findFirst({
      where: and(
        eq(tinderProfileTable.tinderId, data.tinderId),
        eq(tinderProfileTable.userId, data.userId),
      ),
    });
    if (!existing) {
      throw new Error(
        `Failed to replace profile ${data.tinderId}: ownership changed before processing.`,
      );
    }

    if (data.startOver) {
      // The saved ranking can describe someone else's data.
      await purgeTinderSwipeRankProfilesInTx(tx, [data.tinderId]);
    } else if (
      !tinderBirthDatesMatch(
        existing.birthDate,
        anonymizedTinderJson.User.birth_date,
      ) ||
      !tinderCreateDatesMatch(
        existing.createDate,
        anonymizedTinderJson.User.create_date,
      )
    ) {
      throw new Error("Cannot replace a different Tinder account's revision.");
    }

    await tx
      .delete(messageTable)
      .where(eq(messageTable.tinderProfileId, data.tinderId));
    await tx
      .delete(matchTable)
      .where(eq(matchTable.tinderProfileId, data.tinderId));
    await tx
      .delete(tinderUsageTable)
      .where(eq(tinderUsageTable.tinderProfileId, data.tinderId));
    await deleteMediaRowsInTx(
      tx,
      eq(mediaTable.tinderProfileId, data.tinderId),
      orphanedCopies,
    );
    await tx
      .delete(profileMetaTable)
      .where(eq(profileMetaTable.tinderProfileId, data.tinderId));
    await tx
      .delete(jobTable)
      .where(eq(jobTable.tinderProfileId, data.tinderId));
    await tx
      .delete(schoolTable)
      .where(eq(schoolTable.tinderProfileId, data.tinderId));
    // Generated artifacts and purchase records are retained history. A new
    // export updates insights, not the user's previously generated artifacts.

    const [profile] = await tx
      .update(tinderProfileTable)
      .set({
        ...profileData,
        createdAt: existing.createdAt,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(tinderProfileTable.tinderId, data.tinderId),
          eq(tinderProfileTable.userId, data.userId),
        ),
      )
      .returning();
    if (!profile)
      throw new Error(`Failed to replace profile ${data.tinderId}.`);

    for (let index = 0; index < usage.length; index += 500) {
      await tx.insert(tinderUsageTable).values(usage.slice(index, index + 500));
    }
    for (let index = 0; index < matchesInput.length; index += 500) {
      await tx
        .insert(matchTable)
        .values(matchesInput.slice(index, index + 500));
    }
    for (let index = 0; index < messagesInput.length; index += 1000) {
      await tx
        .insert(messageTable)
        .values(messagesInput.slice(index, index + 1000));
    }
    if (media.length > 0) await tx.insert(mediaTable).values(media);
    await applyPhotoChoiceInTx(
      tx,
      "tinder",
      data.tinderId,
      data.consentBlurred,
      orphanedCopies,
    );

    const fullProfile = await tx.query.tinderProfileTable.findFirst({
      where: eq(tinderProfileTable.tinderId, data.tinderId),
      with: { usage: true, matches: { with: { messages: true } } },
    });
    if (!fullProfile)
      throw new Error(`Failed to load profile ${data.tinderId}.`);
    await tx.insert(profileMetaTable).values({
      ...computeProfileMeta(fullProfile),
      id: createId("pmeta"),
      tinderProfileId: data.tinderId,
      hingeProfileId: null,
    });
    await tx.insert(originalAnonymizedFileTable).values({
      id: createId("oaf"),
      dataProvider: "TINDER",
      swipestatsVersion: "SWIPESTATS_4",
      file: null,
      blobUrl: data.blobUrl,
      userId: data.userId,
    });
    await markTransientUploadCommittedInTx(
      tx,
      data.transientUpload,
      data.tinderId,
    );
    return profile;
  });
  await deleteBlurredCopies(orphanedCopies);

  return {
    profile: result,
    metrics: {
      processingTimeMs: Date.now() - startTime,
      usageDays: usage.length,
      matchCount: matchesInput.length,
      messageCount: messagesInput.length,
      photoCount: media.length,
      hasPhotos: media.length > 0,
      jsonSizeMB:
        Buffer.byteLength(JSON.stringify(anonymizedTinderJson), "utf8") /
        1024 /
        1024,
    },
  };
}

export async function resetTinderProfile(tinderId: string): Promise<void> {
  console.log(`\n🗑️  Resetting profile: ${tinderId}`);

  const orphanedCopies: string[] = [];
  await withTransaction(async (tx) => {
    await lockTinderProviderMutationsInTx(tx);
    await lockTinderProfileUploadInTx(tx, tinderId);
    // Delete in order: messages → matches → usage → media → profileMeta → profile
    // messages first because they have onDelete: "restrict" on matchId
    await tx
      .delete(messageTable)
      .where(eq(messageTable.tinderProfileId, tinderId));
    await tx.delete(matchTable).where(eq(matchTable.tinderProfileId, tinderId));
    await tx
      .delete(tinderUsageTable)
      .where(eq(tinderUsageTable.tinderProfileId, tinderId));
    await deleteMediaRowsInTx(
      tx,
      eq(mediaTable.tinderProfileId, tinderId),
      orphanedCopies,
    );
    await tx
      .delete(profileMetaTable)
      .where(eq(profileMetaTable.tinderProfileId, tinderId));
    await purgeTinderSwipeRankProfilesInTx(tx, [tinderId]);
    // The stats roast (ai_output.tinderProfileId FK, onDelete cascade) goes when
    // the profile row below is deleted - no explicit delete needed.
    await tx
      .delete(tinderProfileTable)
      .where(eq(tinderProfileTable.tinderId, tinderId));
  });
  await deleteBlurredCopies(orphanedCopies);

  invalidatePublicSwipeRankCache();
  console.log(`✅ Profile reset complete: ${tinderId}\n`);
}
