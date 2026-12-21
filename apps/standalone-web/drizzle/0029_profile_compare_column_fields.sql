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
ALTER TABLE "comparison_column" ADD COLUMN "provider_details" jsonb DEFAULT '{}'::jsonb NOT NULL;