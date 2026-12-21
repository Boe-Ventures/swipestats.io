import { and, eq, isNull } from "drizzle-orm";

import type { AttachmentMetadata, ResourceType } from "../db/schema";
import { db } from "../db";
import { attachmentTable } from "../db/schema";
import type { BlobMetadata, BlobUploadResult } from "./blob.service";
import { rayaPhotoUrl } from "@/lib/profile-compare/raya-photos";
import { BlobService } from "./blob.service";

// Types
export interface AttachmentCreateInput {
  file: Buffer | File;
  filename: string;
  originalFilename: string;
  mimeType: string;
  size: number;
  resourceType: ResourceType;
  resourceId: string;
  uploadedBy: string;
  metadata?: BlobMetadata;
}

export interface AttachmentWithBlob {
  id: string;
  resourceType: ResourceType;
  resourceId: string;
  uploadedBy: string;
  filename: string;
  originalFilename: string;
  mimeType: string;
  size: number;
  url: string;
  metadata: AttachmentMetadata;
  createdAt: Date;
  deletedAt: Date | null;
  blobMetadata?: BlobMetadata;
}

export interface AttachmentUploadResult extends AttachmentWithBlob {
  blobResult: BlobUploadResult;
}

/**
 * Upload a file and create an attachment record
 */
export async function uploadAttachment(
  input: AttachmentCreateInput,
): Promise<AttachmentUploadResult> {
  try {
    console.log(
      `📎 Creating attachment for ${input.resourceType}:${input.resourceId}`,
    );

    // Upload to blob storage
    const blobResult = await BlobService.uploadImage(
      input.file,
      input.filename,
      input.uploadedBy,
      {
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        metadata: input.metadata,
      },
    );

    // Create database record
    const [attachment] = await db
      .insert(attachmentTable)
      .values({
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        uploadedBy: input.uploadedBy,
        filename: input.filename,
        originalFilename: input.originalFilename,
        mimeType: input.mimeType,
        size: input.size,
        url: blobResult.url,
        metadata: input.metadata || {},
      })
      .returning();

    if (!attachment) {
      // Cleanup blob if database insert fails
      await BlobService.delete(blobResult.url).catch(console.error);
      throw new Error("Failed to create attachment record");
    }

    console.log(`✅ Attachment created: ${attachment.id}`);

    return {
      ...attachment,
      metadata: attachment.metadata ?? {},
      blobResult,
      blobMetadata: blobResult.metadata,
    };
  } catch (error) {
    console.error("❌ Attachment upload failed:", error);
    throw new Error(
      `Failed to upload attachment: ${error instanceof Error ? error.message : "Unknown error"}`,
    );
  }
}

/**
 * Upload multiple attachments
 */
export async function uploadMultipleAttachments(
  inputs: AttachmentCreateInput[],
): Promise<{
  success: AttachmentUploadResult[];
  failed: { input: AttachmentCreateInput; error: string }[];
}> {
  // Pair each settled upload with its input so both lists keep input order.
  const results = await Promise.all(
    inputs.map(async (input) => {
      try {
        return {
          ok: true as const,
          input,
          value: await uploadAttachment(input),
        };
      } catch (error) {
        return { ok: false as const, input, error };
      }
    }),
  );

  const success: AttachmentUploadResult[] = [];
  const failed: { input: AttachmentCreateInput; error: string }[] = [];
  for (const result of results) {
    if (result.ok) {
      success.push(result.value);
    } else {
      failed.push({
        input: result.input,
        error:
          result.error instanceof Error
            ? result.error.message
            : "Unknown error",
      });
    }
  }

  return { success, failed };
}

/**
 * Get attachments for a resource
 */
export async function getAttachments(
  resourceType: ResourceType,
  resourceId: string,
  userId?: string,
): Promise<AttachmentWithBlob[]> {
  try {
    const attachments = await db.query.attachmentTable.findMany({
      where: and(
        userId ? eq(attachmentTable.uploadedBy, userId) : undefined,
        eq(attachmentTable.resourceType, resourceType),
        eq(attachmentTable.resourceId, resourceId),
        isNull(attachmentTable.deletedAt),
      ),
      orderBy: (table, { desc }) => [desc(table.createdAt)],
    });

    return attachments.map((attachment) => ({
      ...attachment,
      metadata: attachment.metadata ?? {},
    }));
  } catch (error) {
    console.error("❌ Get attachments failed:", error);
    throw new Error(
      `Failed to get attachments: ${error instanceof Error ? error.message : "Unknown error"}`,
    );
  }
}

/**
 * Get a single attachment by ID
 */
export async function getAttachment(
  id: string,
): Promise<AttachmentWithBlob | null> {
  try {
    const attachment = await db.query.attachmentTable.findFirst({
      where: and(eq(attachmentTable.id, id), isNull(attachmentTable.deletedAt)),
    });

    if (!attachment) return null;

    return {
      ...attachment,
      metadata: attachment.metadata ?? {},
    };
  } catch (error) {
    console.error("❌ Get attachment failed:", error);
    throw new Error(
      `Failed to get attachment: ${error instanceof Error ? error.message : "Unknown error"}`,
    );
  }
}

/**
 * Delete an attachment (hard delete + blob cleanup).
 *
 * Hard delete (not soft): when a user deletes a photo they expect it gone for
 * good, and the row's `url` is covered by a unique index. A soft-deleted row
 * keeps occupying that url slot, so a later re-upload/re-import of the same
 * (stable) URL silently collides and drops the photo. Removing the row frees the
 * slot. The FK from comparison_column_content.attachmentId cascades, so the
 * photo also disappears from any comparison column it was used in.
 */
export async function deleteAttachment(
  id: string,
  userId: string,
): Promise<{ success: boolean }> {
  try {
    console.log(`🗑️ Deleting attachment: ${id}`);

    // Get attachment to verify ownership and get blob URL
    const attachment = await getAttachment(id);
    if (!attachment) {
      throw new Error("Attachment not found");
    }

    // Verify ownership (only uploader can delete)
    if (attachment.uploadedBy !== userId) {
      throw new Error("You can only delete your own attachments");
    }

    // Hard delete the row (cascades to comparison_column_content references).
    await db.delete(attachmentTable).where(eq(attachmentTable.id, id));

    // Delete from blob storage (fire and forget - don't fail if blob deletion fails)
    if (!rayaPhotoUrl.safeParse(attachment.url).success)
      BlobService.delete(attachment.url).catch((error: unknown) => {
        console.error(`⚠️ Failed to delete blob ${attachment.url}:`, error);
      });

    console.log(`✅ Attachment deleted: ${id}`);
    return { success: true };
  } catch (error) {
    console.error("❌ Delete attachment failed:", error);
    throw new Error(
      `Failed to delete attachment: ${error instanceof Error ? error.message : "Unknown error"}`,
    );
  }
}

/**
 * Delete all attachments for a resource
 */
export async function deleteResourceAttachments(
  resourceType: ResourceType,
  resourceId: string,
  userId: string,
): Promise<{
  deleted: number;
  failed: string[];
}> {
  try {
    console.log(
      `🗑️ Deleting all attachments for ${resourceType}:${resourceId}`,
    );

    const attachments = await getAttachments(resourceType, resourceId);

    // Filter to only include attachments owned by the user
    const userAttachments = attachments.filter(
      (att) => att.uploadedBy === userId,
    );

    if (userAttachments.length === 0) {
      return { deleted: 0, failed: [] };
    }

    // Delete storage first. If any blob fails, retain every attachment row so
    // its URL remains available for an honest, retryable erasure attempt.
    const blobUrls = userAttachments
      .map((att) => att.url)
      .filter((url) => !rayaPhotoUrl.safeParse(url).success);
    await BlobService.deleteBulkOrThrow(blobUrls);

    // Hard delete all of this user's attachment rows only after storage has
    // confirmed the complete batch.
    await db
      .delete(attachmentTable)
      .where(
        and(
          eq(attachmentTable.resourceType, resourceType),
          eq(attachmentTable.resourceId, resourceId),
          eq(attachmentTable.uploadedBy, userId),
        ),
      );

    console.log(
      `✅ Deleted ${userAttachments.length} attachments for ${resourceType}:${resourceId}`,
    );
    return { deleted: userAttachments.length, failed: [] };
  } catch (error) {
    console.error("❌ Delete resource attachments failed:", error);
    throw new Error(
      `Failed to delete resource attachments: ${error instanceof Error ? error.message : "Unknown error"}`,
    );
  }
}

/**
 * Update attachment metadata
 */
export async function updateAttachmentMetadata(
  id: string,
  userId: string,
  metadata: AttachmentMetadata,
): Promise<AttachmentWithBlob> {
  try {
    console.log(`📝 Updating attachment metadata: ${id}`);

    // Verify ownership
    const attachment = await getAttachment(id);
    if (!attachment) {
      throw new Error("Attachment not found");
    }

    if (attachment.uploadedBy !== userId) {
      throw new Error("You can only update your own attachments");
    }

    // Update metadata
    const [updatedAttachment] = await db
      .update(attachmentTable)
      .set({
        metadata: { ...attachment.metadata, ...metadata },
      })
      .where(eq(attachmentTable.id, id))
      .returning();

    if (!updatedAttachment) {
      throw new Error("Failed to update attachment metadata");
    }

    console.log(`✅ Attachment metadata updated: ${id}`);
    return {
      ...updatedAttachment,
      metadata: updatedAttachment.metadata ?? {},
    };
  } catch (error) {
    console.error("❌ Update attachment metadata failed:", error);
    throw new Error(
      `Failed to update attachment metadata: ${error instanceof Error ? error.message : "Unknown error"}`,
    );
  }
}

/**
 * Copy attachment to another resource
 */
export async function copyAttachment(
  sourceAttachmentId: string,
  targetResourceType: ResourceType,
  targetResourceId: string,
  userId: string,
): Promise<AttachmentUploadResult> {
  try {
    console.log(
      `📋 Copying attachment ${sourceAttachmentId} to ${targetResourceType}:${targetResourceId}`,
    );

    const sourceAttachment = await getAttachment(sourceAttachmentId);
    if (!sourceAttachment) {
      throw new Error("Source attachment not found");
    }

    // Copy blob to new location
    const newFilename = `copy-of-${sourceAttachment.filename}`;
    const blobResult = await BlobService.copy(
      sourceAttachment.url,
      `${targetResourceType}/${targetResourceId}/${newFilename}`,
      { addRandomSuffix: true },
    );

    // Create new attachment record
    const [newAttachment] = await db
      .insert(attachmentTable)
      .values({
        resourceType: targetResourceType,
        resourceId: targetResourceId,
        uploadedBy: userId,
        filename: newFilename,
        originalFilename: `copy-of-${sourceAttachment.originalFilename}`,
        mimeType: sourceAttachment.mimeType,
        size: sourceAttachment.size,
        url: blobResult.url,
        metadata: sourceAttachment.metadata,
      })
      .returning();

    if (!newAttachment) {
      // Cleanup blob if database insert fails
      await BlobService.delete(blobResult.url).catch(console.error);
      throw new Error("Failed to create copied attachment record");
    }

    console.log(`✅ Attachment copied: ${newAttachment.id}`);
    return {
      ...newAttachment,
      blobResult,
      metadata: newAttachment.metadata ?? {},
    };
  } catch (error) {
    console.error("❌ Copy attachment failed:", error);
    throw new Error(
      `Failed to copy attachment: ${error instanceof Error ? error.message : "Unknown error"}`,
    );
  }
}

// Service object export with clean API
export const AttachmentService = {
  upload: uploadAttachment,
  uploadMultiple: uploadMultipleAttachments,
  get: getAttachment,
  getAll: getAttachments,
  delete: deleteAttachment,
  deleteAll: deleteResourceAttachments,
  updateMetadata: updateAttachmentMetadata,
  copy: copyAttachment,
} as const;
