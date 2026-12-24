CREATE TYPE "public"."upload_job_kind" AS ENUM('PHOTOS', 'MESSAGES');--> statement-breakpoint
CREATE TYPE "public"."upload_job_status" AS ENUM('PENDING', 'RUNNING', 'DONE', 'FAILED');--> statement-breakpoint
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
ALTER TABLE "upload_job" ADD CONSTRAINT "upload_job_tinder_profile_id_tinder_profile_tinder_id_fk" FOREIGN KEY ("tinder_profile_id") REFERENCES "public"."tinder_profile"("tinder_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "upload_job" ADD CONSTRAINT "upload_job_hinge_profile_id_hinge_profile_hinge_id_fk" FOREIGN KEY ("hinge_profile_id") REFERENCES "public"."hinge_profile"("hinge_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "upload_job_status_idx" ON "upload_job" USING btree ("kind","status","queued_at");