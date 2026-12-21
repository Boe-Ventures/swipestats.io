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
ALTER TABLE "profile_comparison_feedback" ADD COLUMN "comparison_id" text;--> statement-breakpoint
ALTER TABLE "comparison_photo_verdict" ADD CONSTRAINT "comparison_photo_verdict_comparison_id_profile_comparison_id_fk" FOREIGN KEY ("comparison_id") REFERENCES "public"."profile_comparison"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comparison_photo_verdict" ADD CONSTRAINT "comparison_photo_verdict_attachment_id_attachment_id_fk" FOREIGN KEY ("attachment_id") REFERENCES "public"."attachment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comparison_photo_verdict" ADD CONSTRAINT "comparison_photo_verdict_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cpv_comparison_attachment_author_unique" ON "comparison_photo_verdict" USING btree ("comparison_id","attachment_id","author_id");--> statement-breakpoint
CREATE INDEX "cpv_attachment_id_idx" ON "comparison_photo_verdict" USING btree ("attachment_id");--> statement-breakpoint
ALTER TABLE "profile_comparison_feedback" ADD CONSTRAINT "pcf_comparison_fk" FOREIGN KEY ("comparison_id") REFERENCES "public"."profile_comparison"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pcf_comparison_id_idx" ON "profile_comparison_feedback" USING btree ("comparison_id");