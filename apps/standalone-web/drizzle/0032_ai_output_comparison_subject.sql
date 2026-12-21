ALTER TABLE "ai_output" DROP CONSTRAINT "ai_output_subject_key";--> statement-breakpoint
ALTER TABLE "ai_output" DROP CONSTRAINT "ai_output_one_subject";--> statement-breakpoint
ALTER TABLE "ai_output" ADD COLUMN "comparison_id" text;--> statement-breakpoint
ALTER TABLE "ai_output" ADD CONSTRAINT "ai_output_comparison_id_profile_comparison_id_fk" FOREIGN KEY ("comparison_id") REFERENCES "public"."profile_comparison"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_output_comparison_id_idx" ON "ai_output" USING btree ("comparison_id");--> statement-breakpoint
ALTER TABLE "ai_output" ADD CONSTRAINT "ai_output_subject_key" UNIQUE NULLS NOT DISTINCT("kind","scope","tinder_profile_id","hinge_profile_id","column_id","comparison_id");--> statement-breakpoint
ALTER TABLE "ai_output" ADD CONSTRAINT "ai_output_one_subject" CHECK (num_nonnulls("ai_output"."tinder_profile_id", "ai_output"."hinge_profile_id", "ai_output"."column_id", "ai_output"."comparison_id") = 1);