ALTER TYPE "public"."SwipeRankImageReviewStatus" ADD VALUE 'OWNER_ONLY';--> statement-breakpoint
ALTER TABLE "media" ADD COLUMN "private_original_url" text;