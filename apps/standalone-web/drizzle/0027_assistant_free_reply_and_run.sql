ALTER TABLE "assistant_thread" ADD COLUMN "last_run" jsonb;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "assistant_free_reply_used_at" timestamp with time zone;