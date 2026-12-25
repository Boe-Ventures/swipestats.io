ALTER TABLE "match" RENAME COLUMN "conversation_estimate" TO "ai_conversation_verdict";--> statement-breakpoint
ALTER TABLE "profile_meta" RENAME COLUMN "real_conversations_claimed_at" TO "real_conversations_started_at";--> statement-breakpoint
DROP INDEX "profile_meta_real_conversations_queue_idx";--> statement-breakpoint
ALTER TABLE "profile_meta" DROP COLUMN "real_conversations_attempts";--> statement-breakpoint
ALTER TABLE "profile_meta" DROP COLUMN "real_conversations_version";--> statement-breakpoint
ALTER TABLE "profile_meta" DROP COLUMN "real_conversations_computed_at";