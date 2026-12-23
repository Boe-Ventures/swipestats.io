CREATE TYPE "public"."MessageSender" AS ENUM('user', 'match', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."MessageSenderSource" AS ENUM('export', 'inferred');--> statement-breakpoint
ALTER TABLE "match" ADD COLUMN "user_message_count" integer;--> statement-breakpoint
ALTER TABLE "match" ADD COLUMN "match_message_count" integer;--> statement-breakpoint
ALTER TABLE "match" ADD COLUMN "match_response_time_median_seconds" integer;--> statement-breakpoint
ALTER TABLE "match" ADD COLUMN "hinge_conversation_id" text;--> statement-breakpoint
ALTER TABLE "message" ADD COLUMN "sender" "MessageSender" DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE "message" ADD COLUMN "sender_source" "MessageSenderSource";--> statement-breakpoint
ALTER TABLE "message" ADD COLUMN "reactions" jsonb;--> statement-breakpoint
ALTER TABLE "message" ADD COLUMN "gif_description" text;