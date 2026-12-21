ALTER TABLE "comparison_column" ADD COLUMN "source_column_id" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "display_name" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "birth_date" date;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "reported_age" integer;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "age_reported_at" timestamp;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "gender" "Gender";--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "nationality" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "height_cm" integer;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "hometown" text;--> statement-breakpoint
ALTER TABLE "comparison_column" ADD CONSTRAINT "comparison_column_source_column_id_comparison_column_id_fk" FOREIGN KEY ("source_column_id") REFERENCES "public"."comparison_column"("id") ON DELETE set null ON UPDATE no action;