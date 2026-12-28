import { syncHingeSubscriptionEvents } from "./hinge-subscription-events";
import { eq, sql } from "drizzle-orm";
import { toSnakeCase } from "drizzle-orm/casing";
import {
  mergeHingeCsvActivity,
  hingeCsvUploadMetrics,
} from "@/lib/hinge/csv-activity";

import type { AnonymizedHingeDataJSON } from "@/lib/interfaces/HingeDataJSON";
import { withTransaction, type TransactionClient } from "@/server/db";
import {
  applyPhotoChoiceInTx,
  deleteBlurredCopies,
  deleteMediaRowsInTx,
  planMediaReconciliation,
} from "@/server/services/profile/blurred-photo.service";
import { queueTextRedactionInTx } from "../research/queue";
import {
  hingeProfileTable,
  hingeInteractionTable,
  hingePromptTable,
  matchTable,
  messageTable,
  mediaTable,
  profileMetaTable,
} from "@/server/db/schema";
import { createId } from "@/server/db/utils";
import { getEarliestHingeAccountSignup } from "@/lib/hinge/account-period";
import { fetchVerifiedHingeBlob } from "./hinge-blob.service";
import { archiveHingeUploadInTx } from "./hinge-archive.service";
import { transformHingeJsonToProfile } from "./hinge-transform.service";
import { createHingeMessagesAndMatches } from "./hinge-messages.service";
import { createHingeProfileMeta } from "./hinge-meta.service";
import {
  transformHingePromptsForDb,
  type HingeProfileResult,
} from "./hinge.service";
import {
  prepareHingeAdditiveRows,
  getHingeMatchTimestampIdentity,
  type ExistingMatchByMatchedAt,
  type InteractionBackfill,
  type MatchBackfill,
  type MessageBackfill,
  type MessageSequenceUpdate,
} from "./hinge-additive-rows";
import { filterHingeJsonByConsent } from "@/lib/utils/filterHingePayload";
import {
  lockHingeProfileUploadsInTx,
  lockHingeProviderMutationsInTx,
} from "./hinge-upload-lock";
import { transformHingeMediaToDb } from "./hinge-media.service";
import { shouldApplyHingeProfileSnapshot } from "./hinge-profile-snapshot";
import { hingeProfileOwnedBy } from "./hinge-ownership";
import {
  cleanupCommittedTransientUpload,
  lockTransientUploadForMutationInTx,
  markTransientUploadCommittedInTx,
  type TransientUploadBinding,
} from "../transient-upload.service";

/**
 * Helper: Recompute profile meta in transaction
 */
async function recomputeHingeProfileMetaInTx(
  tx: TransactionClient,
  hingeId: string,
): Promise<void> {
  // Delete old profile meta
  await tx
    .delete(profileMetaTable)
    .where(eq(profileMetaTable.hingeProfileId, hingeId));

  // Fetch profile with all relations
  const fullProfile = await tx.query.hingeProfileTable.findFirst({
    where: eq(hingeProfileTable.hingeId, hingeId),
    with: {
      matches: {
        with: {
          messages: true,
        },
      },
      interactions: true,
    },
  });

  if (!fullProfile) {
    throw new Error(`Failed to fetch profile for meta computation: ${hingeId}`);
  }

  // Compute and insert new meta
  const profileMeta = createHingeProfileMeta(fullProfile);
  await tx.insert(profileMetaTable).values({
    ...profileMeta,
    id: createId("pmeta"),
    tinderProfileId: null,
    hingeProfileId: hingeId,
  });
}

/** For an upsert: sets these columns to the values of the incoming row. */
function fromIncomingRow(columns: string[]) {
  return Object.fromEntries(
    columns.map((column) => [
      column,
      sql`excluded.${sql.identifier(toSnakeCase(column))}`,
    ]),
  );
}

/**
 * Updates rows that are already saved. They go in batches, as upserts on the
 * id: one query per row took most of the time of a second upload.
 */
async function refreshExistingHingeRows(
  tx: TransactionClient,
  matchBackfills: MatchBackfill[],
  messageBackfills: MessageBackfill[],
  messageSequenceUpdates: MessageSequenceUpdate[],
  interactionBackfills: InteractionBackfill[],
): Promise<{
  matchCount: number;
  messageCount: number;
  interactionCount: number;
}> {
  for (let i = 0; i < matchBackfills.length; i += 500) {
    await tx
      .insert(matchTable)
      .values(
        matchBackfills.slice(i, i + 500).map(({ id, row }) => ({ ...row, id })),
      )
      .onConflictDoUpdate({
        target: matchTable.id,
        set: fromIncomingRow([
          "order",
          "totalMessageCount",
          "textCount",
          "gifCount",
          "gestureCount",
          "otherMessageTypeCount",
          "initialMessageAt",
          "lastMessageAt",
          "responseTimeMedianSeconds",
          "conversationDurationDays",
          "messageImbalanceRatio",
          "longestGapHours",
          "didMatchReply",
          "lastMessageFrom",
          "userMessageCount",
          "matchMessageCount",
          "matchResponseTimeMedianSeconds",
          "like",
          "likedAt",
          "outcome",
          "weMet",
        ]),
      });
  }

  for (let i = 0; i < messageBackfills.length; i += 1000) {
    await tx
      .insert(messageTable)
      .values(
        messageBackfills
          .slice(i, i + 1000)
          .map(({ id, row }) => ({ ...row, id })),
      )
      .onConflictDoUpdate({
        target: messageTable.id,
        set: fromIncomingRow([
          "messageType",
          "to",
          "sentDateRaw",
          "content",
          "charCount",
          "contentRaw",
          "type",
          "gifUrl",
          "order",
          "timeSinceLastMessage",
          "timeSinceLastMessageRelative",
        ]),
      });
  }

  for (const { id, metrics } of messageSequenceUpdates) {
    await tx.update(messageTable).set(metrics).where(eq(messageTable.id, id));
  }

  for (let i = 0; i < interactionBackfills.length; i += 1000) {
    await tx
      .insert(hingeInteractionTable)
      .values(
        interactionBackfills
          .slice(i, i + 1000)
          .map(({ id, row }) => ({ ...row, id })),
      )
      .onConflictDoUpdate({
        target: hingeInteractionTable.id,
        set: fromIncomingRow(["matchId", "threadOrigin", "threadState"]),
      });
  }

  return {
    matchCount: matchBackfills.length,
    messageCount: messageBackfills.length + messageSequenceUpdates.length,
    interactionCount: interactionBackfills.length,
  };
}

/**
 * Adds a file's data to the saved Hinge profile, which keeps its ID and link.
 * The file is another export of the same account, or of one the person had
 * before it.
 *
 * Flow:
 * 1. Update profile metadata (demographics, preferences, etc.)
 * 2. Pair existing matches by timestamp and multiplicity; insert the remainder
 * 3. Insert new matches + their messages
 * 4. Merge interactions with occurrence-aware timestamp deduplication
 * 5. Replace prompts (delete old, insert new - represents current state)
 * 6. Merge media, or delete prior photos when consent is withdrawn
 * 7. Recompute ProfileMeta from all matches/interactions
 * 8. Store original file
 */
export async function additiveUpdateHingeProfile(data: {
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

  console.log(`\n📊 Additive update for Hinge profile: ${data.hingeId}`);
  console.log(`   User ID: ${data.userId}`);

  // Fetch JSON from blob storage
  const fetchStart = Date.now();
  const verifiedHingeJson =
    data.verifiedJson ??
    (await fetchVerifiedHingeBlob(data.blobUrl, data.hingeId, {
      consume: data.consumeBlob ?? false,
    }));
  let anonymizedHingeJson = filterHingeJsonByConsent(verifiedHingeJson, {
    sharePhotos: data.consentPhotos ?? true,
    shareWorkInfo: data.consentWork ?? true,
  });
  console.log(`   ✓ Blob fetched (${Date.now() - fetchStart}ms)`);

  const jsonString = JSON.stringify(anonymizedHingeJson);
  const jsonSizeMB = (jsonString.length / 1024 / 1024).toFixed(2);

  const orphanedCopies: string[] = [];
  const result = await withTransaction(async (tx) => {
    await lockTransientUploadForMutationInTx(tx, data.transientUpload);
    await lockHingeProviderMutationsInTx(tx);
    await lockHingeProfileUploadsInTx(tx, [data.hingeId]);
    await queueTextRedactionInTx(tx, "HINGE", [data.hingeId]);
    // 1. Update profile metadata
    const transformStart = Date.now();
    const existingProfileState = await tx.query.hingeProfileTable.findFirst({
      where: hingeProfileOwnedBy(data.hingeId, data.userId),
      columns: {
        csvActivity: true,
        createDate: true,
        firstAccountCreateDate: true,
        lastSeenAt: true,
        workplaces: true,
        workplacesDisplayed: true,
      },
    });
    if (!existingProfileState) {
      throw new Error(
        `Failed to update Hinge profile ${data.hingeId}: ownership changed before processing.`,
      );
    }
    const archive = await archiveHingeUploadInTx(tx, {
      ...data,
      verifiedJson: verifiedHingeJson,
    });
    anonymizedHingeJson = archive.json;
    const profileData = transformHingeJsonToProfile(anonymizedHingeJson, {
      hingeId: data.hingeId,
      userId: data.userId,
      timezone: data.timezone,
      country: data.country,
    });

    const firstAccountCreateDate = getEarliestHingeAccountSignup(
      existingProfileState,
      profileData.createDate,
    );
    // The transform always parses account.last_seen; its declared insert
    // type just leaves the column optional.
    if (!profileData.lastSeenAt) {
      throw new Error("Hinge last-seen timestamp is missing");
    }
    // A file from an earlier account only adds history: the newest account's
    // profile stays, whichever was uploaded first.
    const applyCurrentSnapshot =
      profileData.createDate >= existingProfileState.createDate &&
      shouldApplyHingeProfileSnapshot(
        existingProfileState.lastSeenAt,
        profileData.lastSeenAt,
      );
    const csvActivity = mergeHingeCsvActivity(
      existingProfileState.csvActivity,
      anonymizedHingeJson.CsvActivity,
    );
    const subscriptionsChanged =
      JSON.stringify(csvActivity?.subscriptions ?? []) !==
      JSON.stringify(existingProfileState.csvActivity?.subscriptions ?? []);
    const csvChanged =
      subscriptionsChanged ||
      (csvActivity?.events.length ?? 0) !==
        (existingProfileState.csvActivity?.events.length ?? 0) ||
      (csvActivity?.tables.length ?? 0) !==
        (existingProfileState.csvActivity?.tables.length ?? 0);
    const profilePrivacyChanged =
      !archive.policy.shareWorkInfo &&
      ((existingProfileState.workplaces?.length ?? 0) > 0 ||
        existingProfileState.workplacesDisplayed);
    console.log(
      `   ✓ Profile data transformed (${Date.now() - transformStart}ms)`,
    );

    const updateStart = Date.now();
    const [updatedProfile] = await tx
      .update(hingeProfileTable)
      .set({
        archiveConsent: archive.policy,
        ...(applyCurrentSnapshot
          ? profileData
          : !archive.policy.shareWorkInfo
            ? {
                workplaces: [],
                workplacesDisplayed: false,
              }
            : {}),
        csvActivity,
        firstAccountCreateDate,
        updatedAt: new Date(),
      })
      .where(hingeProfileOwnedBy(data.hingeId, data.userId))
      .returning();
    if (!updatedProfile) {
      throw new Error(
        `Failed to update Hinge profile ${data.hingeId}: ownership changed before processing.`,
      );
    }
    console.log(
      `   ✓ Profile metadata updated (${Date.now() - updateStart}ms)`,
    );

    // 2. Process new matches and messages
    const matchStart = Date.now();
    const { interactionsInput, matchesInput, messagesInput } =
      createHingeMessagesAndMatches(anonymizedHingeJson.Matches, data.hingeId);

    // Fetch existing match timestamps for deduplication
    const existingMatches = await tx.query.matchTable.findMany({
      where: eq(matchTable.hingeProfileId, data.hingeId),
      columns: {
        id: true,
        matchedAt: true,
        hingeConversationId: true,
        order: true,
        like: true,
        match: true,
        likedAt: true,
        outcome: true,
        weMet: true,
      },
      orderBy: (matches, { asc }) => [asc(matches.order)],
    });
    const existingMatchesByMatchedAt: ExistingMatchByMatchedAt = new Map();
    for (const match of existingMatches) {
      const key = getHingeMatchTimestampIdentity(match);
      if (!key) continue;
      const ids = existingMatchesByMatchedAt.get(key) ?? [];
      ids.push({
        id: match.id,
        like: match.like,
        match: match.match,
        likedAt: match.likedAt,
        matchedAt: match.matchedAt,
        outcome: match.outcome,
        weMet: match.weMet,
      });
      existingMatchesByMatchedAt.set(key, ids);
    }
    const existingMessages = await tx.query.messageTable.findMany({
      where: eq(messageTable.hingeProfileId, data.hingeId),
      columns: {
        id: true,
        matchId: true,
        sentDate: true,
        sentDateRaw: true,
        messageType: true,
        contentRaw: true,
        sender: true,
        order: true,
        timeSinceLastMessage: true,
        timeSinceLastMessageRelative: true,
      },
      orderBy: (messages, { asc }) => [asc(messages.id)],
    });

    const existingInteractions = await tx.query.hingeInteractionTable.findMany({
      where: eq(hingeInteractionTable.hingeProfileId, data.hingeId),
      columns: {
        id: true,
        type: true,
        timestamp: true,
        timestampRaw: true,
        matchId: true,
        comment: true,
        threadOrigin: true,
        threadState: true,
      },
      orderBy: (interactions, { asc }) => [asc(interactions.id)],
    });

    const {
      matchesToInsert,
      messagesToInsert,
      interactionsToInsert,
      matchBackfills,
      messageBackfills,
      messageSequenceUpdates,
      interactionBackfills,
      matchEvidenceConflicts,
    } = prepareHingeAdditiveRows(
      existingMatchesByMatchedAt,
      existingMessages,
      existingInteractions,
      matchesInput,
      messagesInput,
      interactionsInput,
    );

    // Insert new matches in batches
    if (matchesToInsert.length > 0) {
      const BATCH_SIZE = 500;
      for (let i = 0; i < matchesToInsert.length; i += BATCH_SIZE) {
        const batch = matchesToInsert.slice(i, i + BATCH_SIZE);
        await tx.insert(matchTable).values(batch);
      }
    }

    // Insert new messages in batches
    if (messagesToInsert.length > 0) {
      const BATCH_SIZE = 1000;
      for (let i = 0; i < messagesToInsert.length; i += BATCH_SIZE) {
        const batch = messagesToInsert.slice(i, i + BATCH_SIZE);
        await tx.insert(messageTable).values(batch);
      }
    }

    console.log(
      `   ✓ Matches merged: ${matchesToInsert.length} new matches, ${messagesToInsert.length} messages (${Date.now() - matchStart}ms)`,
    );
    if (matchEvidenceConflicts.length > 0) {
      console.warn("Hinge additive evidence conflicts", matchEvidenceConflicts);
    }

    // 3. Process new interactions (additive - historical events)
    const interactionStart = Date.now();
    if (interactionsToInsert.length > 0) {
      const BATCH_SIZE = 1000;
      for (let i = 0; i < interactionsToInsert.length; i += BATCH_SIZE) {
        const batch = interactionsToInsert.slice(i, i + BATCH_SIZE);
        await tx.insert(hingeInteractionTable).values(batch);
      }
    }
    console.log(
      `   ✓ Interactions merged: ${interactionsToInsert.length} new (${Date.now() - interactionStart}ms)`,
    );

    const backfillStart = Date.now();
    const refreshed = await refreshExistingHingeRows(
      tx,
      matchBackfills,
      messageBackfills,
      messageSequenceUpdates,
      interactionBackfills,
    );
    console.log(
      `   ✓ Existing rows refreshed: ${refreshed.matchCount} matches, ${refreshed.messageCount} messages, ${refreshed.interactionCount} interactions (${Date.now() - backfillStart}ms)`,
    );

    // 4. Replace prompts only when prompts.json was actually included, and is
    // at least as new as the saved profile.
    // REVIEW(provider assumption): a Hinge export can omit optional sidecars;
    // omission is not evidence that the user's current prompt set is empty.
    const promptStart = Date.now();
    let promptsInput: ReturnType<typeof transformHingePromptsForDb> = [];
    if (applyCurrentSnapshot && anonymizedHingeJson.Prompts !== undefined) {
      await tx
        .delete(hingePromptTable)
        .where(eq(hingePromptTable.hingeProfileId, data.hingeId));

      promptsInput = transformHingePromptsForDb(
        anonymizedHingeJson.Prompts,
        data.hingeId,
      );
      if (promptsInput.length > 0) {
        await tx.insert(hingePromptTable).values(promptsInput);
      }
    }
    console.log(
      anonymizedHingeJson.Prompts === undefined
        ? `   ✓ Prompts preserved (sidecar omitted) (${Date.now() - promptStart}ms)`
        : `   ✓ Prompts replaced: ${promptsInput.length} (${Date.now() - promptStart}ms)`,
    );

    // 5. Merge media, or honor a later withdrawal by deleting prior rows.
    const mediaStart = Date.now();
    let removedPhotoCount = 0;
    let existingPhotoCount = 0;

    const existingMedia = await tx.query.mediaTable.findMany({
      where: eq(mediaTable.hingeProfileId, data.hingeId),
      columns: { url: true },
    });
    const mediaPlan = planMediaReconciliation(
      existingMedia.map((media) => media.url),
      transformHingeMediaToDb(
        anonymizedHingeJson.Media ?? [],
        data.hingeId,
        data.userId,
      ),
      archive.policy.sharePhotos,
    );
    if (mediaPlan.removeExisting) {
      removedPhotoCount = await deleteMediaRowsInTx(
        tx,
        eq(mediaTable.hingeProfileId, data.hingeId),
        orphanedCopies,
      );
    } else {
      existingPhotoCount = existingMedia.length;
    }
    const newMediaInput = mediaPlan.rowsToInsert;
    if (newMediaInput.length > 0) {
      await tx.insert(mediaTable).values(newMediaInput);
    }
    await applyPhotoChoiceInTx(
      tx,
      "hinge",
      data.hingeId,
      data.consentBlurred,
      orphanedCopies,
      mediaPlan.uploaded,
      !applyCurrentSnapshot,
    );
    console.log(
      `   ✓ Media reconciled: ${newMediaInput.length} new, ${removedPhotoCount} removed (${Date.now() - mediaStart}ms)`,
    );

    // 6. Recompute profile meta
    const metaStart = Date.now();
    await recomputeHingeProfileMetaInTx(tx, data.hingeId);
    console.log(`   ✓ Profile meta recomputed (${Date.now() - metaStart}ms)`);

    // Check if this was an idempotent update (no new data)
    if (
      matchesToInsert.length === 0 &&
      messagesToInsert.length === 0 &&
      interactionsToInsert.length === 0 &&
      removedPhotoCount === 0 &&
      newMediaInput.length === 0 &&
      !csvChanged &&
      !profilePrivacyChanged
    ) {
      console.log(
        `   ℹ️  No new data detected - upload was idempotent (same file re-uploaded)`,
      );
    }

    await syncHingeSubscriptionEvents(
      tx,
      data.userId,
      anonymizedHingeJson.CsvActivity?.subscriptions
        ? csvActivity?.subscriptions
        : undefined,
      existingProfileState.csvActivity?.subscriptions,
    );
    await markTransientUploadCommittedInTx(
      tx,
      data.transientUpload,
      data.hingeId,
    );

    return {
      profile: updatedProfile,
      csvMetrics: hingeCsvUploadMetrics(
        anonymizedHingeJson.CsvActivity,
        existingProfileState.csvActivity,
      ),
      matchCount: matchesToInsert.length,
      messageCount: messagesToInsert.length,
      interactionCount: interactionsToInsert.length,
      photoCount: newMediaInput.length,
      hasPhotos: existingPhotoCount + newMediaInput.length > 0,
      promptCount: promptsInput.length,
      // Same export re-uploaded: nothing new merged in.
      isNoOp:
        matchesToInsert.length === 0 &&
        messagesToInsert.length === 0 &&
        interactionsToInsert.length === 0 &&
        removedPhotoCount === 0 &&
        newMediaInput.length === 0 &&
        !csvChanged &&
        !profilePrivacyChanged,
    };
  });
  await deleteBlurredCopies(orphanedCopies);
  await cleanupCommittedTransientUpload(data.transientUpload?.id);

  const totalTime = Date.now() - startTime;
  console.log(`\n✅ Additive update complete for Hinge ${data.hingeId}`);
  console.log(
    `⏱️  Total time: ${totalTime}ms (${(totalTime / 1000).toFixed(2)}s)\n`,
  );

  return {
    profile: result.profile,
    isNoOp: result.isNoOp,
    metrics: {
      processingTimeMs: totalTime,
      matchCount: result.matchCount,
      messageCount: result.messageCount,
      photoCount: result.photoCount,
      promptCount: result.promptCount,
      interactionCount: result.interactionCount,
      hasPhotos: result.hasPhotos,
      jsonSizeMB: parseFloat(jsonSizeMB),
      ...result.csvMetrics,
    },
  };
}
