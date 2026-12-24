CREATE TYPE "public"."photo_review_status" AS ENUM('PENDING', 'RUNNING', 'DONE', 'FAILED');--> statement-breakpoint
CREATE TABLE "photo_review" (
	"id" text PRIMARY KEY NOT NULL,
	"tinder_profile_id" text,
	"hinge_profile_id" text,
	"status" "photo_review_status" DEFAULT 'PENDING' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"queued_at" timestamp NOT NULL,
	"claimed_at" timestamp,
	"last_error" text,
	CONSTRAINT "photo_review_tinderProfileId_unique" UNIQUE("tinder_profile_id"),
	CONSTRAINT "photo_review_hingeProfileId_unique" UNIQUE("hinge_profile_id"),
	CONSTRAINT "photo_review_one_profile" CHECK (num_nonnulls("photo_review"."tinder_profile_id", "photo_review"."hinge_profile_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "photo_review" ADD CONSTRAINT "photo_review_tinder_profile_id_tinder_profile_tinder_id_fk" FOREIGN KEY ("tinder_profile_id") REFERENCES "public"."tinder_profile"("tinder_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_review" ADD CONSTRAINT "photo_review_hinge_profile_id_hinge_profile_hinge_id_fk" FOREIGN KEY ("hinge_profile_id") REFERENCES "public"."hinge_profile"("hinge_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "photo_review_status_idx" ON "photo_review" USING btree ("status","queued_at");