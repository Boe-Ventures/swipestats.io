CREATE TYPE "public"."MessageSender" AS ENUM('user', 'match', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."MessageSenderSource" AS ENUM('export', 'inferred');--> statement-breakpoint
ALTER TABLE "message" ADD COLUMN "sender" "MessageSender" DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE "message" ADD COLUMN "sender_source" "MessageSenderSource";