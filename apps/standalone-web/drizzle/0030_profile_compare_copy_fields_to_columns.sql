-- Profile fields moved from profile_comparison to comparison_column (0029).
-- Copy each comparison's old values into its columns, without overwriting
-- anything a column already has. The old columns are dropped later.
UPDATE "comparison_column" AS cc
SET
  "bio" = COALESCE(cc."bio", pc."default_bio"),
  "height_cm" = COALESCE(cc."height_cm", pc."height_cm"),
  "city" = COALESCE(cc."city", pc."city"),
  "hometown" = COALESCE(cc."hometown", pc."hometown"),
  "education_level" = COALESCE(cc."education_level", pc."education_level")
FROM "profile_comparison" AS pc
WHERE cc."comparison_id" = pc."id";
