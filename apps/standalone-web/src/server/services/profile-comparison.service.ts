import { put } from "@vercel/blob";
import { userPhotoPath } from "@/lib/blob-paths";
import { readPrivateBlob } from "@/server/services/blob.service";
import { and, asc, desc, eq, isNull, inArray, ne, or, sql } from "drizzle-orm";
import {
  identityColumns,
  setUserIdentity,
  withIdentity,
} from "./user-identity.service";
import { isCenteredCrop, type PhotoCrop } from "@/lib/photo-crop";
import { nanoid } from "nanoid";
import sharp from "sharp";

import {
  withProviderDetails,
  type ProviderDetails,
} from "@/lib/profile-compare/profile-fields";
import {
  columnProfileFieldsSchema,
  parseProviderDetails,
  type ColumnProfileFields,
} from "@/lib/profile-compare/profile-fields.schemas";

import { registerRayaPhotos } from "./raya/profile-source";
import { MAX_PROFILE_PHOTOS } from "@/lib/profile-compare/profile-fields";
import { DomainError } from "@/server/domains/error";
import { db, withTransaction, type TransactionClient } from "../db";
import { profileRoastOrNull } from "./ai-output-payload";
import {
  profileRoastLensFromScope,
  type ProfileRoastLensKey,
} from "@/lib/ai/profile-roast-lenses";
import { photosOf } from "./profile/blurred-photo.service";
import {
  downloadImage,
  isFetchablePhotoUrl,
} from "./swipe-rank/image-anonymization.service";
import { prefillColumn, type Prefill } from "./profile-prefill.service";
import {
  profileComparisonTable,
  comparisonColumnTable,
  comparisonColumnContentTable,
  profileComparisonFeedbackTable,
  attachmentTable,
  hingeProfileTable,
  mediaTable,
  tinderProfileTable,
  userTable,
  aiOutputTable,
  type ComparisonColumn,
  type DataProvider,
  type Media,
} from "../db/schema";

/** Apps whose upload keeps photos as media rows. */
export const UPLOAD_PHOTO_APPS = ["TINDER", "HINGE"] as const;
type UploadPhotoApp = (typeof UPLOAD_PHOTO_APPS)[number];

/** The shared profile field names, from the write schema. */
const PROFILE_FIELD_KEYS = columnProfileFieldsSchema.keyof().options;

/** The fields that hold a value; null and undefined drop out. */
function setFieldsOf(fields: ColumnProfileFields): ColumnProfileFields {
  const out: ColumnProfileFields = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value !== null && value !== undefined) {
      Object.assign(out, { [key]: value });
    }
  }
  return out;
}

function profileFieldsOf(column: ComparisonColumn): ColumnProfileFields {
  return Object.fromEntries(
    PROFILE_FIELD_KEYS.map((key) => [key, column[key]]),
  ) satisfies ColumnProfileFields;
}

// Generate a cryptographically secure random share key
function generateShareKey(): string {
  return nanoid(10); // 10 chars: ~55 bits of entropy, collision-resistant
}

type InitialColumn = {
  dataProvider: DataProvider;
  bio?: string | null;
  title?: string;
  photoAttachmentIds?: string[];
  prompts?: { prompt: string; answer: string }[];
  fields?: ColumnProfileFields;
  providerDetails?: ProviderDetails;
};

async function insertColumn(
  tx: TransactionClient,
  userId: string,
  comparisonId: string,
  order: number,
  col: InitialColumn,
) {
  const [column] = await tx
    .insert(comparisonColumnTable)
    .values({
      ...col.fields,
      comparisonId,
      dataProvider: col.dataProvider,
      bio: col.bio,
      title: col.title,
      providerDetails: col.providerDetails,
      order,
    })
    .returning();
  if (!column) throw new Error("Failed to create column");
  // Imports keep every photo in the gallery; a card holds the first few.
  const ids = (col.photoAttachmentIds ?? []).slice(0, MAX_PROFILE_PHOTOS);
  if (ids.length) await assertGalleryOwnership(tx, userId, ids);
  const content = [
    ...ids.map((attachmentId) => ({ type: "photo" as const, attachmentId })),
    ...(col.prompts ?? []).map((prompt) => ({
      type: "prompt" as const,
      ...prompt,
    })),
  ];
  if (content.length) {
    await tx
      .insert(comparisonColumnContentTable)
      .values(
        content.map((item, order) => ({ ...item, columnId: column.id, order })),
      );
  }
  return column;
}

async function assertGalleryOwnership(
  tx: TransactionClient,
  userId: string,
  ids: string[],
) {
  const owned = await tx.query.attachmentTable.findMany({
    where: and(
      inArray(attachmentTable.id, ids),
      eq(attachmentTable.uploadedBy, userId),
      eq(attachmentTable.resourceType, "user_photo"),
      isNull(attachmentTable.deletedAt),
    ),
    columns: { id: true },
  });
  if (owned.length !== new Set(ids).size)
    throw new Error("Some photos are invalid or not yours");
}

export async function createComparison(data: {
  userId: string;
  name?: string;
  profileName?: string;
  age?: number;
  columns: InitialColumn[];
}) {
  return withTransaction(async (tx) => {
    const [comparison] = await tx
      .insert(profileComparisonTable)
      .values({
        userId: data.userId,
        name: data.name,
        profileName: data.profileName,
        age: data.age,
        shareKey: generateShareKey(),
      })
      .returning();
    if (!comparison) throw new Error("Failed to create comparison");
    for (const [order, col] of data.columns.entries()) {
      await insertColumn(tx, data.userId, comparison.id, order, col);
    }
    return comparison;
  });
}

/**
 * Get a single comparison with all columns and content
 */
export async function getComparison(comparisonId: string, userId: string) {
  const comparison = await db.query.profileComparisonTable.findFirst({
    where: and(
      eq(profileComparisonTable.id, comparisonId),
      eq(profileComparisonTable.userId, userId),
    ),
    with: {
      user: { columns: identityColumns },
      columns: {
        orderBy: (columns, { asc }) => [asc(columns.order)],
        with: {
          content: {
            orderBy: (content, { asc }) => [asc(content.order)],
            with: {
              attachment: true,
            },
          },
        },
      },
    },
  });

  if (!comparison) {
    throw new Error("Comparison not found");
  }

  // Roast status lives in ai_output (kind="profile_roast", columnId=column.id).
  // Fetch just the badge metadata for these columns in one query.
  const columnIds = comparison.columns.map((c) => c.id);
  const roastRows = columnIds.length
    ? await db.query.aiOutputTable.findMany({
        where: and(
          eq(aiOutputTable.kind, "profile_roast"),
          inArray(aiOutputTable.columnId, columnIds),
        ),
        columns: {
          columnId: true,
          scope: true,
          tone: true,
          updatedAt: true,
          output: true,
        },
        orderBy: desc(aiOutputTable.updatedAt),
      })
    : [];
  // Newest first, so the first row per column is its latest roast.
  const roastsBySubject = new Map<string, typeof roastRows>();
  for (const r of roastRows) {
    if (!r.columnId) continue;
    roastsBySubject.set(r.columnId, [
      ...(roastsBySubject.get(r.columnId) ?? []),
      r,
    ]);
  }

  // Derive a lightweight roast status per column (roasted? + tone + when, plus
  // the overall tagline/headline for the roast CTA strip) so the edit page can
  // surface it without shipping the full roast payload. Staleness was dropped
  // in favour of on-demand re-roasting.
  const columns = comparison.columns.map((column) => {
    const roasts = roastsBySubject.get(column.id) ?? [];
    const roast = roasts[0];
    // kind="profile_roast" rows always hold a ProfileRoastResult payload.
    const overall =
      (roast && profileRoastOrNull(roast.output)?.overall) ?? null;
    const roastStatus = roast
      ? {
          roasted: true as const,
          lens: profileRoastLensFromScope(roast.scope),
          /** Every roaster that has roasted this profile, newest first. */
          lenses: roasts.map((r) => profileRoastLensFromScope(r.scope)),
          tone: roast.tone,
          updatedAt: roast.updatedAt,
          tagline: overall?.tagline ?? null,
          headline: overall?.headline ?? null,
        }
      : {
          roasted: false as const,
          lens: null,
          lenses: [] as ProfileRoastLensKey[],
          tone: null,
          updatedAt: null,
          tagline: null,
          headline: null,
        };
    return withProviderDetails({ ...column, roastStatus });
  });

  return { ...withIdentity(comparison), columns };
}

/**
 * Get a public comparison by share key (no auth required)
 */
export async function getPublicComparison(shareKey: string) {
  const comparison = await db.query.profileComparisonTable.findFirst({
    where: and(
      eq(profileComparisonTable.shareKey, shareKey),
      eq(profileComparisonTable.isPublic, true),
    ),
    with: {
      user: { columns: identityColumns },
      columns: {
        orderBy: (columns, { asc }) => [asc(columns.order)],
        with: {
          content: {
            orderBy: (content, { asc }) => [asc(content.order)],
            with: {
              attachment: true,
            },
          },
        },
      },
    },
  });

  if (!comparison) {
    throw new Error("Comparison not found or not public");
  }

  // Surface each column's roast on the share page - but only when the owner
  // published that roast too. Comparison-public and roast-public are separate
  // consent bits, so an unpublished roast never leaks here.
  const columnIds = comparison.columns.map((c) => c.id);
  const publishedRoasts =
    columnIds.length > 0
      ? await db.query.aiOutputTable.findMany({
          where: and(
            eq(aiOutputTable.kind, "profile_roast"),
            eq(aiOutputTable.scope, ""),
            eq(aiOutputTable.isPublic, true),
            inArray(aiOutputTable.columnId, columnIds),
          ),
          columns: { columnId: true, shareKey: true, output: true },
        })
      : [];
  const roastByColumn = new Map(
    publishedRoasts.map((row) => [row.columnId, row]),
  );

  return {
    ...withIdentity(comparison, "public"),
    columns: comparison.columns.map((column) => {
      const roast = roastByColumn.get(column.id);
      const overall =
        (roast && profileRoastOrNull(roast.output)?.overall) ?? null;
      return withProviderDetails({
        ...column,
        publishedRoast:
          roast?.shareKey && overall
            ? { shareKey: roast.shareKey, tagline: overall.tagline }
            : null,
      });
    }),
  };
}

/**
 * List all comparisons for a user
 */
export async function listComparisons(userId: string) {
  const comparisons = await db.query.profileComparisonTable.findMany({
    where: eq(profileComparisonTable.userId, userId),
    orderBy: (table, { desc }) => [desc(table.updatedAt)],
    with: {
      user: { columns: identityColumns },
      columns: {
        orderBy: (columns, { asc }) => [asc(columns.order)],
        with: {
          content: {
            orderBy: (content, { asc }) => [asc(content.order)],
            with: {
              attachment: true,
            },
            limit: 1, // Just get first content item for thumbnail
          },
        },
      },
    },
  });

  return comparisons.map((comparison) => withIdentity(comparison));
}

/** Which of the user's profiles each gallery photo is in. */
export async function listPhotoUses(userId: string) {
  const comparisons = await db.query.profileComparisonTable.findMany({
    where: eq(profileComparisonTable.userId, userId),
    columns: { id: true },
    with: {
      columns: {
        columns: { dataProvider: true },
        with: { content: { columns: { attachmentId: true } } },
      },
    },
  });
  return comparisons.flatMap((comparison) =>
    comparison.columns.flatMap((column) =>
      column.content.flatMap(({ attachmentId }) =>
        attachmentId
          ? [{ attachmentId, dataProvider: column.dataProvider }]
          : [],
      ),
    ),
  );
}

// ---- ADMIN (read-only, unscoped) ----------------------------------
//
// The admin profile-compare inspector needs to read ANY user's comparison,
// so these mirror getComparison/listComparisons but drop the userId ownership
// filter. They live behind `adminProcedure` and never mutate.

/**
 * Admin: list every comparison across all users with lightweight aggregates.
 *
 * Supports a visibility filter (all/public/private) and a few sort orders.
 * The per-comparison aggregates (column/photo/prompt/feedback counts, the set
 * of providers, a thumbnail) are folded in-memory over the matching set - fine
 * at admin scale and far simpler than correlated-subquery SQL. Only the page's
 * thumbnails are resolved, to avoid loading every blob URL.
 */
export async function listComparisonsForAdmin(params: {
  page: number;
  limit: number;
  visibility: "all" | "public" | "private";
  sort: "recent" | "feedback" | "columns";
}) {
  const { page, limit, visibility, sort } = params;

  const visibilityWhere =
    visibility === "public"
      ? eq(profileComparisonTable.isPublic, true)
      : visibility === "private"
        ? eq(profileComparisonTable.isPublic, false)
        : undefined;

  // 1. Every matching comparison (one lightweight row each + owner identity).
  const comparisons = await db.query.profileComparisonTable.findMany({
    where: visibilityWhere,
    columns: {
      id: true,
      name: true,
      profileName: true,
      isPublic: true,
      shareKey: true,
      createdAt: true,
      updatedAt: true,
      userId: true,
    },
    with: {
      user: {
        columns: {
          id: true,
          name: true,
          email: true,
          username: true,
          isAnonymous: true,
        },
      },
    },
  });

  const totalCount = comparisons.length;
  if (totalCount === 0) {
    return { comparisons: [], totalCount: 0, totalPages: 0, page };
  }

  const comparisonIds = comparisons.map((c) => c.id);

  // 2. Columns → column count + providers, plus a columnId → comparisonId map.
  const columns = await db.query.comparisonColumnTable.findMany({
    where: inArray(comparisonColumnTable.comparisonId, comparisonIds),
    columns: { id: true, comparisonId: true, dataProvider: true },
  });
  const columnToComparison = new Map(
    columns.map((c) => [c.id, c.comparisonId]),
  );
  const columnIds = columns.map((c) => c.id);

  // 3. Content → photo/prompt counts, plus a contentId → comparisonId map.
  const content = columnIds.length
    ? await db.query.comparisonColumnContentTable.findMany({
        where: inArray(comparisonColumnContentTable.columnId, columnIds),
        columns: { id: true, columnId: true, type: true },
      })
    : [];
  const contentToComparison = new Map(
    content.map((c) => [c.id, columnToComparison.get(c.columnId)]),
  );

  // 4. Feedback (non-deleted) → feedback count. Polymorphic: column- OR
  //    content-targeted, so resolve each row back to its comparison.
  const contentIds = content.map((c) => c.id);
  const fbConditions = [];
  if (columnIds.length)
    fbConditions.push(
      inArray(profileComparisonFeedbackTable.columnId, columnIds),
    );
  if (contentIds.length)
    fbConditions.push(
      inArray(profileComparisonFeedbackTable.contentId, contentIds),
    );
  const feedback = fbConditions.length
    ? await db.query.profileComparisonFeedbackTable.findMany({
        where: and(
          or(...fbConditions),
          isNull(profileComparisonFeedbackTable.deletedAt),
        ),
        columns: { columnId: true, contentId: true },
      })
    : [];

  // 5. Fold aggregates per comparison.
  type Agg = {
    columnCount: number;
    photoCount: number;
    promptCount: number;
    feedbackCount: number;
    providers: string[];
  };
  const emptyAgg = (): Agg => ({
    columnCount: 0,
    photoCount: 0,
    promptCount: 0,
    feedbackCount: 0,
    providers: [],
  });
  const agg = new Map<string, Agg>(comparisonIds.map((id) => [id, emptyAgg()]));
  for (const col of columns) {
    const a = agg.get(col.comparisonId);
    if (!a) continue;
    a.columnCount += 1;
    if (!a.providers.includes(col.dataProvider))
      a.providers.push(col.dataProvider);
  }
  for (const item of content) {
    const cid = columnToComparison.get(item.columnId);
    const a = cid ? agg.get(cid) : undefined;
    if (!a) continue;
    if (item.type === "photo") a.photoCount += 1;
    else if (item.type === "prompt") a.promptCount += 1;
  }
  for (const fb of feedback) {
    const cid = fb.columnId
      ? columnToComparison.get(fb.columnId)
      : fb.contentId
        ? contentToComparison.get(fb.contentId)
        : undefined;
    const a = cid ? agg.get(cid) : undefined;
    if (a) a.feedbackCount += 1;
  }

  // 6. Merge, sort, paginate.
  const merged = comparisons.map((c) => ({
    ...c,
    ...(agg.get(c.id) ?? emptyAgg()),
  }));
  merged.sort((a, b) => {
    if (sort === "feedback") return b.feedbackCount - a.feedbackCount;
    if (sort === "columns") return b.columnCount - a.columnCount;
    return b.updatedAt.getTime() - a.updatedAt.getTime();
  });

  const totalPages = Math.ceil(totalCount / limit);
  const start = (page - 1) * limit;
  const pageItems = merged.slice(start, start + limit);

  // 7. Resolve every photo (ordered by column → content order) for the page
  //    only. The list UI shows a micro grid per comparison and uses the first
  //    photo as the thumbnail.
  const pageIds = pageItems.map((c) => c.id);
  const photosByComparison = new Map<
    string,
    Array<{ url: string; caption: string | null }>
  >();
  if (pageIds.length) {
    const pageColumns = await db.query.comparisonColumnTable.findMany({
      where: inArray(comparisonColumnTable.comparisonId, pageIds),
      columns: { comparisonId: true, order: true },
      orderBy: (t, { asc }) => [asc(t.order)],
      with: {
        content: {
          where: eq(comparisonColumnContentTable.type, "photo"),
          columns: { caption: true, order: true },
          orderBy: (t, { asc }) => [asc(t.order)],
          with: { attachment: { columns: { url: true } } },
        },
      },
    });
    // findMany sorts columns by `order` globally; for any single comparison its
    // columns still appear in ascending order, so appending preserves layout.
    for (const col of pageColumns) {
      const list = photosByComparison.get(col.comparisonId) ?? [];
      for (const ct of col.content) {
        if (ct.attachment?.url) {
          list.push({ url: ct.attachment.url, caption: ct.caption });
        }
      }
      photosByComparison.set(col.comparisonId, list);
    }
  }

  return {
    comparisons: pageItems.map((c) => {
      const photos = photosByComparison.get(c.id) ?? [];
      return {
        ...c,
        photos,
        thumbnailUrl: photos[0]?.url ?? null,
      };
    }),
    totalCount,
    totalPages,
    page,
  };
}

/**
 * Admin: get a single comparison by id WITHOUT the owner scope. Mirrors
 * getComparison but additionally surfaces the owner, the full roast payload
 * per column (incl. whether it was published), and all non-deleted feedback,
 * so an admin can inspect everything that was shared.
 */
export async function getComparisonForAdmin(comparisonId: string) {
  const comparison = await db.query.profileComparisonTable.findFirst({
    where: eq(profileComparisonTable.id, comparisonId),
    with: {
      user: {
        columns: {
          id: true,
          name: true,
          email: true,
          username: true,
          isAnonymous: true,
          swipestatsTier: true,
        },
      },
      columns: {
        orderBy: (columns, { asc }) => [asc(columns.order)],
        with: {
          content: {
            orderBy: (content, { asc }) => [asc(content.order)],
            with: { attachment: true },
          },
        },
      },
    },
  });

  if (!comparison) {
    throw new Error("Comparison not found");
  }

  // Roast state per column lives in ai_output (kind="profile_roast", columnId).
  // Same shape as getComparison, but we also keep `isPublic` so the admin can
  // see whether the owner published the roast on the share page.
  const columnIds = comparison.columns.map((c) => c.id);
  const roastRows = columnIds.length
    ? await db.query.aiOutputTable.findMany({
        where: and(
          eq(aiOutputTable.kind, "profile_roast"),
          inArray(aiOutputTable.columnId, columnIds),
        ),
        columns: {
          columnId: true,
          tone: true,
          isPublic: true,
          updatedAt: true,
          output: true,
        },
      })
    : [];
  const roastByColumn = new Map(roastRows.map((r) => [r.columnId, r]));

  const columns = comparison.columns.map((column) => {
    const roast = roastByColumn.get(column.id);
    const overall =
      (roast && profileRoastOrNull(roast.output)?.overall) ?? null;
    return {
      ...column,
      roast: roast
        ? {
            tone: roast.tone,
            isPublic: roast.isPublic,
            updatedAt: roast.updatedAt,
            tagline: overall?.tagline ?? null,
            headline: overall?.headline ?? null,
            verdict: overall?.verdict ?? null,
          }
        : null,
    };
  });

  // All non-deleted feedback for this comparison (column- or content-targeted),
  // reusing the existing polymorphic aggregator.
  const feedback = await getFeedbackForComparison(comparisonId);

  return { ...comparison, columns, feedback };
}

/**
 * Update comparison metadata. For each field, null clears it and undefined
 * leaves it unchanged.
 */
export async function updateComparison(data: {
  id: string;
  userId: string;
  name?: string | null;
  profileName?: string | null;
  age?: number | null;
  isPublic?: boolean;
}) {
  // Name and age belong to the user, so every comparison shows the edit.
  await setUserIdentity(data.userId, {
    displayName: data.profileName,
    age: data.age,
  });
  const [comparison] = await db
    .update(profileComparisonTable)
    .set({
      name: data.name,
      profileName: data.profileName,
      age: data.age,
      isPublic: data.isPublic,
    })
    .where(
      and(
        eq(profileComparisonTable.id, data.id),
        eq(profileComparisonTable.userId, data.userId),
      ),
    )
    .returning();

  if (!comparison) {
    throw new Error("Comparison not found or unauthorized");
  }

  return comparison;
}

/**
 * Delete a comparison
 */
export async function deleteComparison(id: string, userId: string) {
  // Deleting the comparison cascades to its columns, which cascade to their
  // ai_output roasts (columnId FK, onDelete cascade) - nothing to prune.
  const [deleted] = await db
    .delete(profileComparisonTable)
    .where(
      and(
        eq(profileComparisonTable.id, id),
        eq(profileComparisonTable.userId, userId),
      ),
    )
    .returning();

  if (!deleted) {
    throw new Error("Comparison not found or unauthorized");
  }

  return { success: true };
}

/**
 * Add a new column to a comparison
 */
export async function addColumn(data: {
  comparisonId: string;
  userId: string;
  dataProvider: DataProvider;
  prefill?: boolean;
  bio?: string;
  title?: string;
  /** Gallery photos for the new profile, in order. */
  photoAttachmentIds?: string[];
}) {
  // Verify ownership
  const comparison = await db.query.profileComparisonTable.findFirst({
    where: and(
      eq(profileComparisonTable.id, data.comparisonId),
      eq(profileComparisonTable.userId, data.userId),
    ),
  });

  if (!comparison) {
    throw new Error("Comparison not found or unauthorized");
  }

  const existingColumns = await db.query.comparisonColumnTable.findMany({
    where: eq(comparisonColumnTable.comparisonId, data.comparisonId),
    orderBy: (table, { asc }) => [asc(table.order)],
  });
  const order = (existingColumns.at(-1)?.order ?? -1) + 1;

  // An explicit blank column never borrows another profile's information.
  // Saved Raya details and photos are only prefilled into private comparisons.
  const useSource =
    data.prefill !== false &&
    !(data.dataProvider === "RAYA" && comparison.isPublic);
  const prefill = useSource
    ? await prefillColumn(data.userId, data.dataProvider)
    : undefined;
  const [first] = existingColumns;
  const fields =
    useSource && first && data.dataProvider !== "RAYA"
      ? profileFieldsOf(first)
      : prefill?.fields;
  // The first profile for an app also gets the photos and prompts from its
  // upload. A second one is a new version, so those are picked by hand.
  const fromUpload =
    useSource &&
    !comparison.isPublic &&
    !existingColumns.some((c) => c.dataProvider === data.dataProvider);
  const photoAttachmentIds = data.photoAttachmentIds?.length
    ? data.photoAttachmentIds
    : fromUpload || (data.prefill && prefill?.raya)
      ? await importUploadPhotos(data.userId, data.dataProvider, prefill)
      : [];
  return withTransaction((tx) =>
    insertColumn(tx, data.userId, comparison.id, order, {
      dataProvider: data.dataProvider,
      fields,
      bio: data.bio ?? prefill?.fields.bio,
      title: data.title,
      providerDetails: prefill?.providerDetails,
      prompts: fromUpload ? prefill?.prompts : undefined,
      photoAttachmentIds,
    }),
  );
}

/**
 * Duplicate a column (and all its content) into the same comparison - the
 * "fork to tweak & compare side by side" action. Photos are shared gallery
 * items, so we reuse the same attachment references rather than re-uploading.
 */
export async function duplicateColumn(data: {
  columnId: string;
  userId: string;
}) {
  const source = await db.query.comparisonColumnTable.findFirst({
    where: eq(comparisonColumnTable.id, data.columnId),
    with: {
      comparison: true,
      content: {
        orderBy: (content, { asc }) => [asc(content.order)],
      },
    },
  });

  if (source?.comparison.userId !== data.userId) {
    throw new Error("Column not found or unauthorized");
  }

  // Place the copy after the current last column.
  const lastColumn = await db.query.comparisonColumnTable.findMany({
    where: eq(comparisonColumnTable.comparisonId, source.comparisonId),
    orderBy: (table, { desc }) => [desc(table.order)],
    limit: 1,
  });
  const order = (lastColumn[0]?.order ?? -1) + 1;

  // neon-http has no transaction support - withTransaction runs on the
  // WebSocket (neon-serverless) driver, which does.
  return await withTransaction(async (tx) => {
    const [column] = await tx
      .insert(comparisonColumnTable)
      .values({
        ...profileFieldsOf(source),
        comparisonId: source.comparisonId,
        sourceColumnId: source.id,
        dataProvider: source.dataProvider,
        bio: source.bio,
        title: source.title ? `${source.title} (copy)` : "Copy",
        providerDetails: source.providerDetails,
        order,
      })
      .returning();

    if (!column) {
      throw new Error("Failed to duplicate column");
    }

    if (source.content.length > 0) {
      await tx.insert(comparisonColumnContentTable).values(
        source.content.map((c) => ({
          columnId: column.id,
          type: c.type,
          attachmentId: c.attachmentId,
          caption: c.caption,
          crop: c.crop,
          prompt: c.prompt,
          answer: c.answer,
          order: c.order,
        })),
      );
    }

    return column;
  });
}

/**
 * Update a column
 */
export async function updateColumn(data: {
  columnId: string;
  userId: string;
  bio?: string;
  title?: string;
  order?: number;
  completed?: boolean;
  fields?: ColumnProfileFields;
  /** Also write `fields` to every other column of the comparison. */
  applyFieldsToAll?: boolean;
  /** Untrusted; validated against the column's own app. */
  providerDetails?: unknown;
}) {
  // Verify ownership
  const column = await db.query.comparisonColumnTable.findFirst({
    where: eq(comparisonColumnTable.id, data.columnId),
    with: {
      comparison: true,
    },
  });

  if (column?.comparison.userId !== data.userId) {
    throw new Error("Column not found or unauthorized");
  }

  const [updated] = await db
    .update(comparisonColumnTable)
    .set({
      ...data.fields,
      providerDetails:
        data.providerDetails === undefined
          ? column.providerDetails
          : parseProviderDetails(column.dataProvider, data.providerDetails),
      bio: data.bio !== undefined ? data.bio : column.bio,
      title: data.title !== undefined ? data.title : column.title,
      order: data.order !== undefined ? data.order : column.order,
      // Toggle completion: stamp now when marking done, clear when undone.
      completedAt:
        data.completed === undefined
          ? column.completedAt
          : data.completed
            ? new Date()
            : null,
    })
    .where(eq(comparisonColumnTable.id, data.columnId))
    .returning();

  if (!updated) {
    throw new Error("Failed to update column");
  }

  // "Save to all": each column keeps its own copy, nothing inherits.
  // App-only details never spread; other apps don't have them.
  // "Save to all" copies only the values that are set: a field left empty
  // clears this card but never wipes another card's value.
  const sharedFields =
    data.applyFieldsToAll && data.fields ? setFieldsOf(data.fields) : null;
  if (sharedFields && Object.keys(sharedFields).length > 0) {
    await db
      .update(comparisonColumnTable)
      .set(sharedFields)
      .where(eq(comparisonColumnTable.comparisonId, column.comparisonId));
  }

  return updated;
}

/**
 * Reorder columns within a comparison. Takes the full desired ordering and
 * writes each column's new `order` index in a single transaction.
 */
export async function reorderColumns(data: {
  comparisonId: string;
  userId: string;
  columnOrders: Array<{ id: string; order: number }>;
}) {
  // Verify ownership of the parent comparison
  const comparison = await db.query.profileComparisonTable.findFirst({
    where: eq(profileComparisonTable.id, data.comparisonId),
  });

  if (comparison?.userId !== data.userId) {
    throw new Error("Comparison not found or unauthorized");
  }

  // Only touch columns that actually belong to this comparison.
  await withTransaction(async (tx) => {
    for (const columnOrder of data.columnOrders) {
      await tx
        .update(comparisonColumnTable)
        .set({ order: columnOrder.order })
        .where(
          and(
            eq(comparisonColumnTable.id, columnOrder.id),
            eq(comparisonColumnTable.comparisonId, data.comparisonId),
          ),
        );
    }
  });

  return { success: true };
}

/**
 * Remove a column from a comparison. Cascades to the column's content and any
 * feedback (FKs are onDelete: "cascade"), so a single delete is sufficient.
 */
export async function removeColumn(data: { columnId: string; userId: string }) {
  // Verify ownership via the parent comparison
  const column = await db.query.comparisonColumnTable.findFirst({
    where: eq(comparisonColumnTable.id, data.columnId),
    with: {
      comparison: true,
    },
  });

  if (column?.comparison.userId !== data.userId) {
    throw new Error("Column not found or unauthorized");
  }

  // Deleting the column cascades to its ai_output roast (columnId FK).
  await db
    .delete(comparisonColumnTable)
    .where(eq(comparisonColumnTable.id, data.columnId));

  return { success: true };
}

/**
 * Add content (photo or prompt) to a column
 */
export async function addContentToColumn(data: {
  columnId: string;
  userId: string;
  type: "photo" | "prompt";
  attachmentId?: string;
  caption?: string;
  prompt?: string;
  answer?: string;
}) {
  if (data.type === "photo") {
    if (!data.attachmentId) throw new Error("A gallery photo is required");
    const [photo] = await addPhotosToColumn({
      userId: data.userId,
      columnId: data.columnId,
      photos: [{ attachmentId: data.attachmentId, caption: data.caption }],
    });
    if (!photo) throw new Error("Failed to add photo");
    return photo;
  }
  if (data.attachmentId) throw new Error("A prompt cannot reference a photo");
  // Verify ownership
  const column = await db.query.comparisonColumnTable.findFirst({
    where: eq(comparisonColumnTable.id, data.columnId),
    with: {
      comparison: true,
      content: {
        orderBy: (content, { desc }) => [desc(content.order)],
        limit: 1,
      },
    },
  });

  if (column?.comparison.userId !== data.userId) {
    throw new Error("Column not found or unauthorized");
  }

  // Get the highest order number for existing content
  const order = (column.content[0]?.order ?? -1) + 1;

  const [content] = await db
    .insert(comparisonColumnContentTable)
    .values({
      columnId: data.columnId,
      type: data.type,
      attachmentId: data.attachmentId,
      caption: data.caption,
      prompt: data.prompt,
      answer: data.answer,
      order,
    })
    .returning();

  if (!content) {
    throw new Error("Failed to add content to column");
  }

  return content;
}

/**
 * Bulk-add gallery photos to a column in a single transaction, appended in the
 * given array order.
 *
 * Prefer this over calling `addContentToColumn` N times in parallel: each of those
 * reads the column's current max `order` independently, so concurrent calls all
 * see the same value and collide on order (every photo lands at the same index,
 * leaving the final order undefined). Here the max is read once and the inserts
 * get sequential `order` values, so the photos keep the order they were passed.
 */
export async function addPhotosToColumn(data: {
  columnId: string;
  userId: string;
  photos: Array<{ attachmentId: string; caption?: string }>;
}) {
  if (data.photos.length === 0) return [];

  return withTransaction(async (tx) => {
    // Verify column ownership and read the current max order in one query.
    const column = await tx.query.comparisonColumnTable.findFirst({
      where: eq(comparisonColumnTable.id, data.columnId),
      with: {
        comparison: true,
        content: {
          orderBy: (content, { desc }) => [desc(content.order)],
          limit: 1,
        },
      },
    });

    if (column?.comparison.userId !== data.userId) {
      throw new Error("Column not found or unauthorized");
    }

    await assertGalleryOwnership(
      tx,
      data.userId,
      data.photos.map((p) => p.attachmentId),
    );

    const [existing] = await tx
      .select({ photos: sql<number>`count(*)::int` })
      .from(comparisonColumnContentTable)
      .where(
        and(
          eq(comparisonColumnContentTable.columnId, data.columnId),
          eq(comparisonColumnContentTable.type, "photo"),
        ),
      );
    if ((existing?.photos ?? 0) + data.photos.length > MAX_PROFILE_PHOTOS) {
      throw new DomainError({
        code: "BAD_REQUEST",
        message: `A profile can hold up to ${MAX_PROFILE_PHOTOS} photos.`,
      });
    }

    const startOrder = (column.content[0]?.order ?? -1) + 1;

    const rows = await tx
      .insert(comparisonColumnContentTable)
      .values(
        data.photos.map((photo, index) => ({
          columnId: data.columnId,
          type: "photo" as const,
          attachmentId: photo.attachmentId,
          caption: photo.caption,
          order: startOrder + index,
        })),
      )
      .returning();

    return rows;
  });
}

/**
 * Reorder content within a column
 */
export async function reorderContent(data: {
  columnId: string;
  userId: string;
  contentOrders: Array<{ id: string; order: number }>;
}) {
  // Verify ownership
  const column = await db.query.comparisonColumnTable.findFirst({
    where: eq(comparisonColumnTable.id, data.columnId),
    with: {
      comparison: true,
    },
  });

  if (column?.comparison.userId !== data.userId) {
    throw new Error("Column not found or unauthorized");
  }

  // Update the order of each content item
  await withTransaction(async (tx) => {
    for (const contentOrder of data.contentOrders) {
      await tx
        .update(comparisonColumnContentTable)
        .set({ order: contentOrder.order })
        .where(
          and(
            eq(comparisonColumnContentTable.id, contentOrder.id),
            eq(comparisonColumnContentTable.columnId, data.columnId),
          ),
        );
    }
  });

  return { success: true };
}

/**
 * Make a column's photos exactly these attachments, in this order. Photos
 * already on the column keep their caption, and their crop unless one is
 * given; the rest must be the user's gallery photos. Prompts follow the
 * photos in their current order.
 */
export async function setColumnPhotos(data: {
  columnId: string;
  userId: string;
  photos: Array<{ attachmentId: string; crop?: PhotoCrop | null }>;
}) {
  const ids = [...new Set(data.photos.map((p) => p.attachmentId))];
  const cropOf = new Map(data.photos.map((p) => [p.attachmentId, p.crop]));
  if (ids.length > MAX_PROFILE_PHOTOS) {
    throw new DomainError({
      code: "BAD_REQUEST",
      message: `A profile can hold up to ${MAX_PROFILE_PHOTOS} photos.`,
    });
  }

  await withTransaction(async (tx) => {
    const column = await tx.query.comparisonColumnTable.findFirst({
      where: eq(comparisonColumnTable.id, data.columnId),
      with: {
        comparison: true,
        content: { orderBy: (content, { asc }) => [asc(content.order)] },
      },
    });
    if (column?.comparison.userId !== data.userId) {
      throw new Error("Column not found or unauthorized");
    }

    // The first row for each attachment stays; every other photo row goes.
    const photos = column.content.filter((c) => c.type === "photo");
    const kept = new Map<string, string>();
    for (const p of photos) {
      if (p.attachmentId && ids.includes(p.attachmentId)) {
        if (!kept.has(p.attachmentId)) kept.set(p.attachmentId, p.id);
      }
    }
    const removed = photos.filter(
      (p) => !p.attachmentId || kept.get(p.attachmentId) !== p.id,
    );
    if (removed.length > 0) {
      await tx.delete(comparisonColumnContentTable).where(
        inArray(
          comparisonColumnContentTable.id,
          removed.map((p) => p.id),
        ),
      );
    }

    const added = ids.filter((id) => !kept.has(id));
    if (added.length > 0) {
      await assertGalleryOwnership(tx, data.userId, added);
      const rows = await tx
        .insert(comparisonColumnContentTable)
        .values(
          added.map((attachmentId) => ({
            columnId: data.columnId,
            type: "photo" as const,
            attachmentId,
            order: 0,
          })),
        )
        .returning();
      for (const row of rows) kept.set(row.attachmentId!, row.id);
    }

    const sequence = [
      ...ids.map((id) => kept.get(id)!),
      ...column.content.filter((c) => c.type !== "photo").map((c) => c.id),
    ];
    const attachmentOf = new Map([...kept].map(([a, id]) => [id, a]));
    for (const [order, id] of sequence.entries()) {
      const crop = cropOf.get(attachmentOf.get(id) ?? "");
      await tx
        .update(comparisonColumnContentTable)
        .set(
          crop === undefined
            ? { order }
            : // A crop that changes nothing shows the photo uncropped.
              { order, crop: crop && !isCenteredCrop(crop) ? crop : null },
        )
        .where(eq(comparisonColumnContentTable.id, id));
    }
  });

  return { success: true };
}

/**
 * Update content (caption, prompt, answer)
 */
export async function updateContent(data: {
  contentId: string;
  userId: string;
  caption?: string;
  crop?: PhotoCrop | null;
  prompt?: string;
  answer?: string;
}) {
  // Verify ownership
  const content = await db.query.comparisonColumnContentTable.findFirst({
    where: eq(comparisonColumnContentTable.id, data.contentId),
    with: {
      column: {
        with: {
          comparison: true,
        },
      },
    },
  });

  if (content?.column.comparison.userId !== data.userId) {
    throw new Error("Content not found or unauthorized");
  }

  const [updated] = await db
    .update(comparisonColumnContentTable)
    .set({
      // An empty caption removes it; undefined leaves it as it is.
      caption:
        data.caption !== undefined
          ? data.caption.trim() || null
          : content.caption,
      // Null, or a crop that changes nothing, shows the photo uncropped.
      crop:
        data.crop !== undefined
          ? data.crop && !isCenteredCrop(data.crop)
            ? data.crop
            : null
          : content.crop,
      prompt: data.prompt !== undefined ? data.prompt : content.prompt,
      answer: data.answer !== undefined ? data.answer : content.answer,
    })
    .where(eq(comparisonColumnContentTable.id, data.contentId))
    .returning();

  if (!updated) {
    throw new Error("Failed to update content");
  }

  return updated;
}

/**
 * Delete content from a column
 */
export async function deleteContentFromColumn(data: {
  contentId: string;
  userId: string;
}) {
  // Verify ownership
  const content = await db.query.comparisonColumnContentTable.findFirst({
    where: eq(comparisonColumnContentTable.id, data.contentId),
    with: {
      column: {
        with: {
          comparison: true,
        },
      },
    },
  });

  if (content?.column.comparison.userId !== data.userId) {
    throw new Error("Content not found or unauthorized");
  }

  await db
    .delete(comparisonColumnContentTable)
    .where(eq(comparisonColumnContentTable.id, data.contentId));

  return { success: true };
}

/**
 * Create feedback on content item or column
 */
export async function createFeedback(data: {
  contentId?: string;
  columnId?: string;
  comparisonId?: string;
  authorId: string;
  rating?: number;
  body?: string;
}) {
  // Validate that exactly one target is provided
  const targets = [data.contentId, data.columnId, data.comparisonId].filter(
    Boolean,
  );
  if (targets.length !== 1) {
    throw new Error("Provide exactly one of contentId, columnId, comparisonId");
  }
  // Validate that at least rating or body is provided
  if (data.rating === undefined && !data.body) {
    throw new Error("Must provide rating or comment body");
  }

  // Verify the target exists and belongs to a public comparison. Feedback is
  // only ever submitted from the public share page, so a private comparison
  // (or a guessed content/column id) must be rejected.
  if (data.contentId) {
    const content = await db.query.comparisonColumnContentTable.findFirst({
      where: eq(comparisonColumnContentTable.id, data.contentId),
      with: {
        column: {
          with: {
            comparison: true,
          },
        },
      },
    });
    if (!content) {
      throw new Error("Content not found");
    }
    if (!content.column?.comparison?.isPublic) {
      throw new Error("Comparison is not public");
    }
  } else if (data.comparisonId) {
    const comparison = await db.query.profileComparisonTable.findFirst({
      where: eq(profileComparisonTable.id, data.comparisonId),
      columns: { isPublic: true },
    });
    if (!comparison?.isPublic) {
      throw new Error("Comparison is not public");
    }
  } else if (data.columnId) {
    const column = await db.query.comparisonColumnTable.findFirst({
      where: eq(comparisonColumnTable.id, data.columnId),
      with: {
        comparison: true,
      },
    });
    if (!column) {
      throw new Error("Column not found");
    }
    if (!column.comparison?.isPublic) {
      throw new Error("Comparison is not public");
    }
  }

  const [feedback] = await db
    .insert(profileComparisonFeedbackTable)
    .values({
      contentId: data.contentId ?? null,
      columnId: data.columnId ?? null,
      comparisonId: data.comparisonId ?? null,
      authorId: data.authorId,
      rating: data.rating ?? null,
      body: data.body ?? null,
    })
    .returning();

  if (!feedback) {
    throw new Error("Failed to create feedback");
  }

  return feedback;
}

/**
 * Get feedback for a content item
 */
export async function getFeedbackForContent(contentId: string) {
  const feedback = await db.query.profileComparisonFeedbackTable.findMany({
    where: and(
      eq(profileComparisonFeedbackTable.contentId, contentId),
      isNull(profileComparisonFeedbackTable.deletedAt),
    ),
    orderBy: (table, { desc }) => [desc(table.createdAt)],
    with: {
      author: true,
    },
  });

  return feedback;
}

/**
 * Get feedback for a column (bio/overall)
 */
export async function getFeedbackForColumn(columnId: string) {
  const feedback = await db.query.profileComparisonFeedbackTable.findMany({
    where: and(
      eq(profileComparisonFeedbackTable.columnId, columnId),
      isNull(profileComparisonFeedbackTable.deletedAt),
    ),
    orderBy: (table, { desc }) => [desc(table.createdAt)],
    with: {
      author: true,
    },
  });

  return feedback;
}

/**
 * Get all feedback for a comparison
 */
export async function getFeedbackForComparison(comparisonId: string) {
  // Get all columns for this comparison
  const columns = await db.query.comparisonColumnTable.findMany({
    where: eq(comparisonColumnTable.comparisonId, comparisonId),
    with: {
      content: true,
    },
  });

  const columnIds = columns.map((col) => col.id);
  const contentIds = columns.flatMap((col) => col.content.map((c) => c.id));

  const conditions = [
    eq(profileComparisonFeedbackTable.comparisonId, comparisonId),
  ];
  if (columnIds.length > 0) {
    conditions.push(
      inArray(profileComparisonFeedbackTable.columnId, columnIds),
    );
  }
  if (contentIds.length > 0) {
    conditions.push(
      inArray(profileComparisonFeedbackTable.contentId, contentIds),
    );
  }

  const allFeedback = await db.query.profileComparisonFeedbackTable.findMany({
    where: and(
      or(...conditions),
      isNull(profileComparisonFeedbackTable.deletedAt),
    ),
    orderBy: (table, { desc }) => [desc(table.createdAt)],
    with: {
      author: true,
      content: {
        with: {
          column: true,
        },
      },
      column: true,
    },
  });

  return allFeedback;
}

/**
 * Get comparison + available photos for friend creation
 * Returns comparison metadata and all photos from the comparison owner
 */
export async function getForFriendCreation(shareKey: string) {
  // Get comparison by shareKey (don't require isPublic - shareKey is permission)
  const comparison = await db.query.profileComparisonTable.findFirst({
    where: eq(profileComparisonTable.shareKey, shareKey),
    with: {
      user: {
        columns: {
          id: true,
          name: true,
        },
      },
      columns: {
        orderBy: (columns, { asc }) => [asc(columns.order)],
        columns: {
          dataProvider: true,
        },
      },
    },
  });

  if (!comparison) {
    throw new Error("Comparison not found");
  }

  // Get all photos from the comparison owner
  const photos = await db.query.attachmentTable.findMany({
    where: and(
      eq(attachmentTable.uploadedBy, comparison.userId),
      eq(attachmentTable.resourceType, "user_photo"),
      // Imported Raya photos are not offered to friends through other links.
      sql`${attachmentTable.metadata}->>'source' is distinct from 'raya'`,
      isNull(attachmentTable.deletedAt),
    ),
    orderBy: (table, { desc }) => [desc(table.createdAt)],
  });

  return {
    comparison: {
      id: comparison.id,
      name: comparison.name,
      profileName: comparison.profileName,
      age: comparison.age,
      shareKey: comparison.shareKey,
      // The friend's version inherits the app the comparison is built around
      // so the preview + published column match the other columns.
      dataProvider: deriveComparisonProvider(comparison.columns),
    },
    owner: {
      id: comparison.user.id,
      name: comparison.user.name,
    },
    photos,
  };
}

/**
 * Default data provider for a friend-created column: mirror the comparison's
 * existing columns (the first one in display order), falling back to Hinge when
 * there are none yet. The friend can override this from the create UI.
 */
function deriveComparisonProvider(
  columns: { dataProvider: DataProvider }[],
): DataProvider {
  return columns[0]?.dataProvider ?? "HINGE";
}

/**
 * Create a column from a friend (requires anonymous user)
 */
export async function createFriendColumn(data: {
  shareKey: string;
  userId: string;
  columnLabel: string;
  photoAttachmentIds: string[];
  dataProvider?: DataProvider;
}) {
  // Verify user is anonymous
  const user = await db.query.userTable.findFirst({
    where: eq(userTable.id, data.userId),
  });

  if (!user) {
    throw new Error("User not found");
  }

  if (!user.isAnonymous) {
    throw new Error("Only anonymous users can create friend columns");
  }

  // Get comparison by shareKey
  const comparison = await db.query.profileComparisonTable.findFirst({
    where: eq(profileComparisonTable.shareKey, data.shareKey),
  });

  if (!comparison) {
    throw new Error("Comparison not found");
  }

  // Verify all photos belong to the comparison owner
  const photos = await db.query.attachmentTable.findMany({
    where: and(
      inArray(attachmentTable.id, data.photoAttachmentIds),
      eq(attachmentTable.uploadedBy, comparison.userId),
      eq(attachmentTable.resourceType, "user_photo"),
      // Imported Raya photos are not offered to friends through other links.
      sql`${attachmentTable.metadata}->>'source' is distinct from 'raya'`,
      isNull(attachmentTable.deletedAt),
    ),
  });

  if (photos.length !== data.photoAttachmentIds.length) {
    throw new Error(
      "Some photos are invalid or don't belong to the comparison owner",
    );
  }

  return withTransaction(async (tx) => {
    // Get existing columns to compute order + inherit the comparison's app
    const existingColumns = await tx.query.comparisonColumnTable.findMany({
      where: eq(comparisonColumnTable.comparisonId, comparison.id),
      orderBy: (table, { asc }) => [asc(table.order)],
    });

    const order =
      existingColumns.length > 0
        ? Math.max(...existingColumns.map((c) => c.order)) + 1
        : 0;

    // Use the friend's chosen app, falling back to the comparison's own
    const dataProvider =
      data.dataProvider ?? deriveComparisonProvider(existingColumns);

    // Create column with the selected provider and a custom label
    const [column] = await tx
      .insert(comparisonColumnTable)
      .values({
        comparisonId: comparison.id,
        dataProvider,
        title: data.columnLabel,
        order,
      })
      .returning();

    if (!column) {
      throw new Error("Failed to create column");
    }

    // Add photos to column in order
    for (const [
      photoIndex,
      attachmentId,
    ] of data.photoAttachmentIds.entries()) {
      await tx.insert(comparisonColumnContentTable).values({
        columnId: column.id,
        type: "photo",
        attachmentId,
        order: photoIndex,
      });
    }

    return column;
  });
}

/**
 * Copies an uploaded photo to the user's library and returns its link. The copy
 * outlives the app's own link and a later upload that replaces the photo. When
 * the photo can't be read, the library keeps the link it came with.
 */
async function copyPhotoToLibrary(
  userId: string,
  photo: Pick<Media, "id" | "url" | "privateOriginalUrl">,
) {
  const original = photo.privateOriginalUrl
    ? await readPrivateBlob(photo.privateOriginalUrl)
    : null;
  let file: ReadableStream | Buffer | undefined = original?.stream;
  if (!file && isFetchablePhotoUrl(photo.url)) {
    // Re-encoding makes sure only an image is ever stored.
    file = await downloadImage(photo.url)
      .then((image) => sharp(image).rotate().jpeg({ quality: 92 }).toBuffer())
      .catch(() => undefined);
  }
  if (!file) return photo.url;
  // A fixed path, so building a second board reuses the file.
  const blob = await put(userPhotoPath(userId, photo.id), file, {
    access: "public",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: original?.contentType ?? "image/jpeg",
  });
  return blob.url;
}

/**
 * Get photo summary with ranking for a comparison
 * Groups photos by attachmentId and ranks them by combined score
 */
export async function getPhotoSummary(comparisonId: string, userId: string) {
  // Verify ownership
  const comparison = await db.query.profileComparisonTable.findFirst({
    where: and(
      eq(profileComparisonTable.id, comparisonId),
      eq(profileComparisonTable.userId, userId),
    ),
    with: {
      columns: {
        orderBy: (columns, { asc }) => [asc(columns.order)],
        with: {
          content: {
            orderBy: (content, { asc }) => [asc(content.order)],
            with: {
              attachment: true,
            },
          },
        },
      },
    },
  });

  if (!comparison) {
    throw new Error("Comparison not found or unauthorized");
  }

  // Get all feedback for content items in this comparison
  const contentIds = comparison.columns.flatMap((col) =>
    col.content.map((c) => c.id),
  );

  const allFeedback =
    contentIds.length > 0
      ? await db.query.profileComparisonFeedbackTable.findMany({
          where: and(
            inArray(profileComparisonFeedbackTable.contentId, contentIds),
            isNull(profileComparisonFeedbackTable.deletedAt),
          ),
          with: {
            author: true,
          },
        })
      : [];

  // Group photos by attachmentId
  const photoMap = new Map<
    string,
    {
      attachment: typeof attachmentTable.$inferSelect;
      appearances: Array<{
        columnId: string;
        columnTitle: string | null;
        position: number;
        contentId: string;
      }>;
      ratings: number[];
      comments: Array<{
        id: string;
        body: string;
        author: typeof userTable.$inferSelect;
        createdAt: Date;
      }>;
    }
  >();

  const totalColumns = comparison.columns.length;

  // Process each column's content
  for (const column of comparison.columns) {
    for (const content of column.content) {
      if (
        content.type === "photo" &&
        content.attachmentId &&
        content.attachment
      ) {
        const attachmentId = content.attachmentId;

        let photoData = photoMap.get(attachmentId);
        if (!photoData) {
          photoData = {
            attachment: content.attachment,
            appearances: [],
            ratings: [],
            comments: [],
          };
          photoMap.set(attachmentId, photoData);
        }

        // Add appearance
        photoData.appearances.push({
          columnId: column.id,
          columnTitle: column.title,
          position: content.order,
          contentId: content.id,
        });

        // Add feedback for this content item
        const contentFeedback = allFeedback.filter(
          (f) => f.contentId === content.id,
        );

        for (const feedback of contentFeedback) {
          if (feedback.rating !== null && feedback.rating !== undefined) {
            photoData.ratings.push(feedback.rating);
          }
          if (feedback.body?.trim() && feedback.author) {
            photoData.comments.push({
              id: feedback.id,
              body: feedback.body,
              author: feedback.author,
              createdAt: feedback.createdAt,
            });
          }
        }
      }
    }
  }

  // Calculate scores and rank
  const rankedPhotos = Array.from(photoMap.entries()).map(
    ([attachmentId, data]) => {
      // Calculate average position (0-indexed, lower is better)
      const avgPosition =
        data.appearances.length > 0
          ? data.appearances.reduce((sum, a) => sum + a.position, 0) /
            data.appearances.length
          : 0;

      // Find max position across all columns
      const maxPosition = Math.max(
        ...comparison.columns.map((col) => col.content.length - 1),
        0,
      );

      // Position score: (maxPosition - avgPosition) / maxPosition (0-1 scale)
      const positionScore =
        maxPosition > 0 ? (maxPosition - avgPosition) / maxPosition : 0.5;

      // Frequency score: how many unique columns include this photo
      const uniqueColumns = new Set(data.appearances.map((a) => a.columnId));
      const frequency = uniqueColumns.size;
      const frequencyScore = totalColumns > 0 ? frequency / totalColumns : 0;

      // Rating score: average rating normalized to 0-1
      const avgRating =
        data.ratings.length > 0
          ? data.ratings.reduce((sum, r) => sum + r, 0) / data.ratings.length
          : null;
      const ratingScore = avgRating !== null ? (avgRating + 1) / 6 : 0.5; // Normalize -1 to 5 scale

      // Combined score (weighted)
      const combinedScore =
        positionScore * 0.4 + frequencyScore * 0.3 + ratingScore * 0.3;

      // Calculate position range for this photo
      const positions = data.appearances.map((a) => a.position);
      const photoMinPosition =
        positions.length > 0 ? Math.min(...positions) : 0;
      const photoMaxPosition =
        positions.length > 0 ? Math.max(...positions) : 0;

      return {
        attachmentId,
        attachment: data.attachment,
        rank: 0, // Will be set after sorting
        score: combinedScore,
        avgPosition,
        minPosition: photoMinPosition,
        maxPosition: photoMaxPosition,
        frequency,
        avgRating,
        totalRatings: data.ratings.length,
        comments: data.comments.sort(
          (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
        ),
        appearances: data.appearances,
      };
    },
  );

  // Sort by score (descending) and assign ranks
  rankedPhotos.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    // Tie-breaker: use attachmentId for consistency
    return a.attachmentId.localeCompare(b.attachmentId);
  });

  // Assign ranks
  rankedPhotos.forEach((photo, index) => {
    photo.rank = index + 1;
  });

  return rankedPhotos;
}

// Service object export
/** The photos in the user's newest Tinder or Hinge upload. */
async function findUploadPhotos(userId: string, app: UploadPhotoApp) {
  const newest =
    app === "TINDER"
      ? await db.query.tinderProfileTable.findFirst({
          where: eq(tinderProfileTable.userId, userId),
          orderBy: [desc(tinderProfileTable.createdAt)],
          columns: { tinderId: true },
        })
      : await db.query.hingeProfileTable.findFirst({
          where: eq(hingeProfileTable.userId, userId),
          orderBy: [desc(hingeProfileTable.createdAt)],
          columns: { hingeId: true },
        });
  if (!newest) return [];
  return db.query.mediaTable.findMany({
    where: and(
      "tinderId" in newest
        ? photosOf("tinder", newest.tinderId)
        : photosOf("hinge", newest.hingeId),
      ne(mediaTable.type, "video"),
    ),
    orderBy: [asc(mediaTable.position)],
    limit: MAX_PROFILE_PHOTOS,
  });
}

/** The uploads with photos to start from, with links only their owner can open. */
export async function listUploadPhotos(userId: string) {
  const uploads = await Promise.all(
    UPLOAD_PHOTO_APPS.map(async (app) => ({
      app,
      urls: (await findUploadPhotos(userId, app)).map((photo) =>
        photo.privateOriginalUrl
          ? `/api/media/${photo.id}/original`
          : photo.url,
      ),
    })),
  );
  return uploads.filter((upload) => upload.urls.length > 0);
}

/**
 * Adds the photos from an upload to the user's photo library and returns their
 * ids in order. The unique index on attachment.url means running it again adds
 * nothing twice.
 */
async function importUploadPhotos(
  userId: string,
  app: DataProvider,
  prefill?: Prefill,
): Promise<string[]> {
  if (prefill?.raya?.photoUrls.length) {
    const photos = await registerRayaPhotos(userId, prefill.raya.photoUrls);
    return photos.map((photo) => photo.attachmentId);
  }
  if (app !== "TINDER" && app !== "HINGE") return [];
  const photos = await findUploadPhotos(userId, app);
  if (photos.length === 0) return [];

  const urls = await Promise.all(
    photos.map((photo) => copyPhotoToLibrary(userId, photo)),
  );
  const source = app === "TINDER" ? "tinder" : "hinge";
  await db
    .insert(attachmentTable)
    .values(
      urls.map((url, index) => ({
        resourceType: "user_photo" as const,
        resourceId: "gallery",
        uploadedBy: userId,
        filename: `${source}-photo-${index + 1}.jpg`,
        originalFilename: `${source}-photo-${index + 1}.jpg`,
        mimeType: "image/jpeg",
        size: 0,
        url,
        metadata: { source: `${source}_media` },
      })),
    )
    .onConflictDoNothing({ target: attachmentTable.url });

  const attachments = await db.query.attachmentTable.findMany({
    where: and(
      inArray(attachmentTable.url, urls),
      eq(attachmentTable.uploadedBy, userId),
      eq(attachmentTable.resourceType, "user_photo"),
      isNull(attachmentTable.deletedAt),
    ),
  });
  const idByUrl = new Map(attachments.map((a) => [a.url, a.id]));
  return urls.flatMap((url) => idByUrl.get(url) ?? []);
}

/** Adds an upload's photos to the library without touching any profile. */
export async function importUploadPhotosToLibrary(data: {
  userId: string;
  app: UploadPhotoApp;
}) {
  const ids = await importUploadPhotos(data.userId, data.app);
  if (ids.length === 0) {
    throw new DomainError({
      code: "NOT_FOUND",
      message: "Couldn't find photos in your upload.",
    });
  }
  return { photoCount: ids.length };
}

/**
 * Start a user's first comparison: one column per app they are on, as their
 * profile looks today. Each column is filled from the user's upload for that
 * app: details, photos and Hinge prompts. With no upload it starts empty.
 */
export async function startFromApps(data: {
  userId: string;
  apps: DataProvider[];
  name?: string;
}) {
  const columns = await Promise.all(
    data.apps.map(async (dataProvider) => {
      const prefill = await prefillColumn(data.userId, dataProvider);
      return {
        dataProvider,
        age: prefill.age,
        bio: prefill.fields.bio,
        fields: prefill.fields,
        providerDetails: prefill.providerDetails,
        prompts: prefill.prompts,
        photoAttachmentIds: await importUploadPhotos(
          data.userId,
          dataProvider,
          prefill,
        ),
      };
    }),
  );

  return createComparison({
    userId: data.userId,
    name: data.name,
    age: columns.find((c) => c.age != null)?.age,
    columns,
  });
}

/**
 * The public demo comparison shown on an empty Profile Compare page. Swap the
 * id for a dedicated copy so edits to the owner's own comparison don't change
 * what new users see.
 */
const DEMO_COMPARISON_ID = "prc_8bfdedaa32a042cb9afce87e8ec0b855";

export async function getDemoComparison() {
  const comparison = await db.query.profileComparisonTable.findFirst({
    where: and(
      eq(profileComparisonTable.id, DEMO_COMPARISON_ID),
      eq(profileComparisonTable.isPublic, true),
    ),
    columns: {
      shareKey: true,
      profileName: true,
      age: true,
    },
    with: {
      columns: {
        orderBy: (columns, { asc }) => [asc(columns.order)],
        columns: { id: true, dataProvider: true, city: true, heightCm: true },
        with: {
          content: {
            orderBy: (content, { asc }) => [asc(content.order)],
            where: (content, { eq }) => eq(content.type, "photo"),
            limit: 1,
            with: { attachment: { columns: { url: true } } },
          },
        },
      },
    },
  });
  if (!comparison) return null;

  const { columns, ...profile } = comparison;
  return {
    ...profile,
    city: columns[0]?.city ?? null,
    heightCm: columns[0]?.heightCm ?? null,
    profiles: columns.map((column) => ({
      id: column.id,
      dataProvider: column.dataProvider,
      photoUrl: column.content[0]?.attachment?.url ?? null,
    })),
  };
}

export const ProfileComparisonService = {
  create: createComparison,
  listUploadPhotos,
  importUploadPhotosToLibrary,
  startFromApps,
  getDemo: getDemoComparison,
  get: getComparison,
  getPublic: getPublicComparison,
  list: listComparisons,
  update: updateComparison,
  delete: deleteComparison,
  addColumn,
  updateColumn,
  reorderColumns,
  removeColumn,
  duplicateColumn,
  addContentToColumn,
  addPhotosToColumn,
  listPhotoUses,
  updateContent,
  setColumnPhotos,
  reorderContent,
  deleteContentFromColumn,
  createFeedback,
  getFeedbackForContent,
  getFeedbackForColumn,
  getFeedbackForComparison,
  getForFriendCreation,
  createFriendColumn,
  getPhotoSummary,
} as const;
