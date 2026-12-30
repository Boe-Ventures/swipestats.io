import { sql, type SQL } from "drizzle-orm";

export interface AdminPhoto {
  /** The sharp photo. Null when it is gone and only the blurred copy is left. */
  url: string | null;
  blurredUrl: string | null;
}

/** A photo an admin can open: our own copy, or a link not known to be dead. */
export const viewablePhotoSql = sql`(
  media.private_original_url IS NOT NULL
  OR (
    media.url ~ '^https?://'
    AND media.swipe_rank_image_review_status
      IS DISTINCT FROM 'SOURCE_UNAVAILABLE'
  )
)`;

/** A Tinder profile's first photos for admin pages, sharp, in profile order. */
export function adminPhotosSql(tinderProfileId: SQL, limit: number) {
  return sql<AdminPhoto[]>`coalesce((
    SELECT json_agg(
      json_build_object(
        'url', CASE
          WHEN photo.private_original_url IS NOT NULL
            THEN '/api/media/' || photo.id || '/original'
          WHEN photo.viewable THEN photo.url
        END,
        'blurredUrl', photo.swipe_rank_anonymized_url
      )
      ORDER BY photo.position NULLS LAST, photo.id
    )
    FROM (
      SELECT media.*, ${viewablePhotoSql} AS viewable
      FROM media
      WHERE media.tinder_profile_id = ${tinderProfileId}
        AND media.type IN ('image', 'photo')
        AND (
          ${viewablePhotoSql}
          OR media.swipe_rank_anonymized_url IS NOT NULL
        )
      ORDER BY media.position NULLS LAST, media.id
      LIMIT ${limit}
    ) photo
  ), '[]'::json)`;
}
