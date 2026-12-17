ALTER TABLE "match" ADD COLUMN "conversation_estimate" jsonb;--> statement-breakpoint
ALTER TABLE "profile_meta" ADD COLUMN "real_conversations_status" text;--> statement-breakpoint
ALTER TABLE "profile_meta" ADD COLUMN "real_conversations_count" integer;--> statement-breakpoint
ALTER TABLE "profile_meta" ADD COLUMN "real_conversations_unclear_count" integer;--> statement-breakpoint
ALTER TABLE "profile_meta" ADD COLUMN "real_conversations_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "profile_meta" ADD COLUMN "real_conversations_claimed_at" timestamp;--> statement-breakpoint
ALTER TABLE "profile_meta" ADD COLUMN "real_conversations_version" text;--> statement-breakpoint
ALTER TABLE "profile_meta" ADD COLUMN "real_conversations_computed_at" timestamp;--> statement-breakpoint
CREATE INDEX "profile_meta_real_conversations_queue_idx" ON "profile_meta" USING btree ("real_conversations_status","computed_at");--> statement-breakpoint
ALTER TABLE "profile_meta" ADD CONSTRAINT "profile_meta_real_conversations" CHECK (("profile_meta"."real_conversations_status" IS NULL OR "profile_meta"."real_conversations_status" IN ('PENDING', 'RUNNING', 'READY', 'FAILED')) AND ("profile_meta"."real_conversations_status" IS DISTINCT FROM 'READY' OR "profile_meta"."real_conversations_count" IS NOT NULL) AND ("profile_meta"."real_conversations_count" IS NULL OR ("profile_meta"."real_conversations_count" >= 0 AND coalesce("profile_meta"."real_conversations_unclear_count", 0) >= 0 AND "profile_meta"."real_conversations_count" + coalesce("profile_meta"."real_conversations_unclear_count", 0) <= "profile_meta"."conversations_with_messages")));