CREATE TABLE "campaign_conversion" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"event_name" text NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"test_mode" boolean NOT NULL,
	"acquisition" jsonb,
	"advertising" jsonb,
	"analytics_consent" jsonb,
	"amount" integer,
	"currency" text,
	"accepted_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"request_revision" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_error" text
);
--> statement-breakpoint
ALTER TABLE "billing_checkout" ADD COLUMN "advertising" jsonb;--> statement-breakpoint
ALTER TABLE "billing_checkout" ADD COLUMN "analytics_consent" jsonb;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "attribution_revocations" jsonb;--> statement-breakpoint
ALTER TABLE "campaign_conversion" ADD CONSTRAINT "campaign_conversion_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_conversion_user_idx" ON "campaign_conversion" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "campaign_conversion_delivery_idx" ON "campaign_conversion" USING btree ("accepted_at","next_attempt_at");