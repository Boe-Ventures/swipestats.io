CREATE TYPE "public"."love_age_range" AS ENUM('18_to_20', 'early_20s', 'mid_to_late_20s', 'early_30s', 'mid_to_late_30s', 'early_40s', 'mid_to_late_40s', 'early_50s', 'mid_to_late_50s', 'early_60s', 'mid_to_late_60s');--> statement-breakpoint
CREATE TYPE "public"."MessageSender" AS ENUM('user', 'match', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."MessageSenderSource" AS ENUM('export', 'inferred');--> statement-breakpoint
CREATE TYPE "public"."upload_job_kind" AS ENUM('PHOTOS', 'MESSAGES');--> statement-breakpoint
CREATE TYPE "public"."upload_job_status" AS ENUM('PENDING', 'RUNNING', 'DONE', 'FAILED');--> statement-breakpoint
ALTER TYPE "public"."SwipeRankImageReviewStatus" ADD VALUE 'OWNER_ONLY';--> statement-breakpoint
CREATE TABLE "ai_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"feature" text NOT NULL,
	"model" text NOT NULL,
	"input_tokens" integer NOT NULL,
	"output_tokens" integer NOT NULL,
	"cache_read_tokens" integer NOT NULL,
	"cache_write_tokens" integer NOT NULL,
	"cost_micros" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assistant_daily_usage" (
	"user_id" text NOT NULL,
	"day" date NOT NULL,
	"turns" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "assistant_daily_usage_user_id_day_pk" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
CREATE TABLE "assistant_thread" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"title" text DEFAULT 'New conversation' NOT NULL,
	"messages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"active_turn_id" uuid,
	"active_at" timestamp with time zone,
	"last_run" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "comparison_photo_verdict" (
	"id" text PRIMARY KEY NOT NULL,
	"comparison_id" text NOT NULL,
	"attachment_id" text NOT NULL,
	"author_id" text NOT NULL,
	"rating" smallint,
	"suggestion" text,
	"crop" jsonb,
	"position" smallint,
	"created_at" timestamp NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "upload_job" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "upload_job_kind" NOT NULL,
	"tinder_profile_id" text,
	"hinge_profile_id" text,
	"status" "upload_job_status" DEFAULT 'PENDING' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"queued_at" timestamp NOT NULL,
	"claimed_at" timestamp,
	"last_error" text,
	CONSTRAINT "upload_job_tinder_unique" UNIQUE("kind","tinder_profile_id"),
	CONSTRAINT "upload_job_hinge_unique" UNIQUE("kind","hinge_profile_id"),
	CONSTRAINT "upload_job_one_profile" CHECK (num_nonnulls("upload_job"."tinder_profile_id", "upload_job"."hinge_profile_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "ai_output" DROP CONSTRAINT "ai_output_subject_key";--> statement-breakpoint
ALTER TABLE "ai_output" DROP CONSTRAINT "ai_output_one_subject";--> statement-breakpoint
ALTER TABLE "ai_output" ADD COLUMN "comparison_id" text;--> statement-breakpoint
ALTER TABLE "comparison_column_content" ADD COLUMN "crop" jsonb;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "source_column_id" text;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "height_cm" integer;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "hometown" text;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "job_title" text;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "company" text;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "school" text;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "education_level" "EducationLevel";--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "languages" text[];--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "verified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "dating_intention" text;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "relationship_type" text;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "zodiac" text;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "family_plans" text;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "children" text;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "religion" text;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "politics" text;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "drinking" text;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "smoking" text;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "cannabis" text;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "workout" text;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "pets" text[];--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "interests" text[];--> statement-breakpoint
ALTER TABLE "comparison_column" ADD COLUMN "provider_details" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "love_person" ADD COLUMN "age_range_at_first_meeting" "love_age_range";--> statement-breakpoint
ALTER TABLE "love_person" ADD COLUMN "my_age_range_at_first_meeting" "love_age_range";--> statement-breakpoint
ALTER TABLE "match" ADD COLUMN "ai_conversation_verdict" jsonb;--> statement-breakpoint
ALTER TABLE "match" ADD COLUMN "user_message_count" integer;--> statement-breakpoint
ALTER TABLE "match" ADD COLUMN "match_message_count" integer;--> statement-breakpoint
ALTER TABLE "match" ADD COLUMN "match_response_time_median_seconds" integer;--> statement-breakpoint
ALTER TABLE "match" ADD COLUMN "hinge_conversation_id" text;--> statement-breakpoint
ALTER TABLE "media" ADD COLUMN "private_original_url" text;--> statement-breakpoint
ALTER TABLE "message" ADD COLUMN "sender" "MessageSender" DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE "message" ADD COLUMN "sender_source" "MessageSenderSource";--> statement-breakpoint
ALTER TABLE "message" ADD COLUMN "reactions" jsonb;--> statement-breakpoint
ALTER TABLE "message" ADD COLUMN "gif_description" text;--> statement-breakpoint
ALTER TABLE "profile_comparison_feedback" ADD COLUMN "comparison_id" text;--> statement-breakpoint
ALTER TABLE "profile_meta" ADD COLUMN "real_conversations_status" text;--> statement-breakpoint
ALTER TABLE "profile_meta" ADD COLUMN "real_conversations_count" integer;--> statement-breakpoint
ALTER TABLE "profile_meta" ADD COLUMN "real_conversations_unclear_count" integer;--> statement-breakpoint
ALTER TABLE "profile_meta" ADD COLUMN "real_conversations_started_at" timestamp;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "assistant_free_reply_used_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "display_name" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "birth_date" date;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "reported_age" integer;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "age_reported_at" timestamp;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "gender" "Gender";--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "nationality" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "height_cm" integer;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "hometown" text;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_daily_usage" ADD CONSTRAINT "assistant_daily_usage_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_thread" ADD CONSTRAINT "assistant_thread_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comparison_photo_verdict" ADD CONSTRAINT "comparison_photo_verdict_comparison_id_profile_comparison_id_fk" FOREIGN KEY ("comparison_id") REFERENCES "public"."profile_comparison"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comparison_photo_verdict" ADD CONSTRAINT "comparison_photo_verdict_attachment_id_attachment_id_fk" FOREIGN KEY ("attachment_id") REFERENCES "public"."attachment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comparison_photo_verdict" ADD CONSTRAINT "comparison_photo_verdict_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "upload_job" ADD CONSTRAINT "upload_job_tinder_profile_id_tinder_profile_tinder_id_fk" FOREIGN KEY ("tinder_profile_id") REFERENCES "public"."tinder_profile"("tinder_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "upload_job" ADD CONSTRAINT "upload_job_hinge_profile_id_hinge_profile_hinge_id_fk" FOREIGN KEY ("hinge_profile_id") REFERENCES "public"."hinge_profile"("hinge_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_usage_user_created_idx" ON "ai_usage" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "assistant_thread_user_updated_idx" ON "assistant_thread" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "cpv_comparison_attachment_author_unique" ON "comparison_photo_verdict" USING btree ("comparison_id","attachment_id","author_id");--> statement-breakpoint
CREATE INDEX "cpv_attachment_id_idx" ON "comparison_photo_verdict" USING btree ("attachment_id");--> statement-breakpoint
CREATE INDEX "upload_job_status_idx" ON "upload_job" USING btree ("kind","status","queued_at");--> statement-breakpoint
ALTER TABLE "ai_output" ADD CONSTRAINT "ai_output_comparison_id_profile_comparison_id_fk" FOREIGN KEY ("comparison_id") REFERENCES "public"."profile_comparison"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD CONSTRAINT "comparison_column_source_column_id_comparison_column_id_fk" FOREIGN KEY ("source_column_id") REFERENCES "public"."comparison_column"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_comparison_feedback" ADD CONSTRAINT "pcf_comparison_fk" FOREIGN KEY ("comparison_id") REFERENCES "public"."profile_comparison"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_output_comparison_id_idx" ON "ai_output" USING btree ("comparison_id");--> statement-breakpoint
CREATE INDEX "hinge_interaction_hinge_profile_id_idx" ON "hinge_interaction" USING btree ("hinge_profile_id");--> statement-breakpoint
CREATE INDEX "hinge_interaction_match_id_idx" ON "hinge_interaction" USING btree ("match_id");--> statement-breakpoint
CREATE INDEX "pcf_comparison_id_idx" ON "profile_comparison_feedback" USING btree ("comparison_id");--> statement-breakpoint
ALTER TABLE "ai_output" ADD CONSTRAINT "ai_output_subject_key" UNIQUE NULLS NOT DISTINCT("kind","scope","tinder_profile_id","hinge_profile_id","column_id","comparison_id");--> statement-breakpoint
ALTER TABLE "ai_output" ADD CONSTRAINT "ai_output_one_subject" CHECK (num_nonnulls("ai_output"."tinder_profile_id", "ai_output"."hinge_profile_id", "ai_output"."column_id", "ai_output"."comparison_id") = 1);--> statement-breakpoint
ALTER TABLE "profile_meta" ADD CONSTRAINT "profile_meta_real_conversations" CHECK (("profile_meta"."real_conversations_status" IS NULL OR "profile_meta"."real_conversations_status" IN ('PENDING', 'RUNNING', 'READY', 'FAILED')) AND ("profile_meta"."real_conversations_status" IS DISTINCT FROM 'READY' OR "profile_meta"."real_conversations_count" IS NOT NULL) AND ("profile_meta"."real_conversations_count" IS NULL OR ("profile_meta"."real_conversations_count" >= 0 AND coalesce("profile_meta"."real_conversations_unclear_count", 0) >= 0)));