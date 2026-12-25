ALTER TABLE "media" ADD COLUMN "raya_profile_id" text;--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_raya_profile_id_raya_profile_raya_id_fk" FOREIGN KEY ("raya_profile_id") REFERENCES "public"."raya_profile"("raya_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_raya_profile_id_idx" ON "media" USING btree ("raya_profile_id");--> statement-breakpoint
-- Raya photo links move into "media", where Tinder and Hinge photos are. The old
-- column is emptied, so a photo that is turned off later leaves no link behind.
INSERT INTO "media" ("id", "type", "url", "position", "raya_profile_id")
SELECT 'media_' || md5(p."raya_id" || photo.url), 'photo', photo.url, photo.place - 1, p."raya_id"
FROM "raya_profile" AS p, jsonb_array_elements_text(p."photo_urls") WITH ORDINALITY AS photo(url, place)
ON CONFLICT DO NOTHING;--> statement-breakpoint
UPDATE "raya_profile" SET "photo_urls" = '[]'::jsonb WHERE "photo_urls" <> '[]'::jsonb;
