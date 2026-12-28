import type {
  AnonymizedTinderDataJSON,
  SwipestatsProfilePayload,
} from "@/lib/interfaces/TinderDataJSON";
import { isNewPhotoFormat } from "@/lib/interfaces/TinderDataJSON";
import {
  anonymizedTinderDataSchema,
  anonymizedUsageSchema,
  fullTinderDataSchema,
  type FullTinderDataParsed,
  type TinderMessageReaction,
} from "@/lib/interfaces/TinderDataJSON.schema";
import { isRecord } from "@/lib/utils/guards";
import { z } from "zod";

import { parseWithoutOddFields } from "./provider-boundary-validation";
import { withExtras } from "./saved-extras";
import { deriveTinderProfileIdFromExport } from "./tinder-profile-id";

const REQUIRED_USER_FIELDS: PropertyKey[] = [
  "birth_date",
  "create_date",
  "gender",
  "gender_filter",
  "interested_in",
];
const OPTIONAL_MESSAGE_FIELDS: PropertyKey[] = [
  "message",
  "type",
  "fixed_height",
  "reactions",
];

/** An odd value here is left out of the import instead of rejecting it. */
function optionalTinderField(path: PropertyKey[]): PropertyKey[] | null {
  const [section, field, , , messageField] = path;
  if (section === "User" && field && !REQUIRED_USER_FIELDS.includes(field))
    return path.slice(0, 2);
  if (
    section === "Messages" &&
    messageField &&
    OPTIONAL_MESSAGE_FIELDS.includes(messageField)
  )
    return path.slice(0, 5);
  return null;
}

/**
 * Validate that Tinder JSON has required fields
 */
export function isValidTinderJson(
  tinderJson: FullTinderDataParsed | AnonymizedTinderDataJSON,
): [boolean, Record<string, { message: string; [key: string]: unknown }>] {
  const errors: Record<string, { message: string; [key: string]: unknown }> =
    {};

  // Validate Usage data
  if (!tinderJson.Usage || typeof tinderJson.Usage !== "object") {
    const topLevelKeys = Object.keys(tinderJson).slice(0, 20).join(", ");
    errors.usage_missing = {
      message: "Usage object is missing or invalid",
      availableFields: topLevelKeys,
      hasUsageField: "Usage" in tinderJson,
      usageType: typeof tinderJson.Usage,
    };
    return [false, errors];
  }

  // Check for all expected usage metrics
  const usageMetrics: (keyof typeof tinderJson.Usage)[] = [
    "app_opens",
    "swipes_likes",
    "swipes_passes",
    "matches",
    "messages_sent",
    "messages_received",
  ];
  for (const metric of usageMetrics) {
    if (!tinderJson.Usage[metric]) {
      console.warn(`⚠️  Usage.${metric} is missing`);
    }
  }

  if (!Object.values(tinderJson.Usage.app_opens).length) {
    errors.app_opens = {
      message: "No app opens detected",
      appOpens: tinderJson.Usage.app_opens,
    };
  }

  // Validate Messages array
  if (!tinderJson.Messages || !Array.isArray(tinderJson.Messages)) {
    console.warn("⚠️  Messages array is missing or invalid");
    errors.messages_invalid = {
      message: "Messages array is missing or invalid",
    };
  } else {
    console.log(`✓ Found ${tinderJson.Messages.length} matches`);
  }

  // Validate User data
  if (!tinderJson.User || typeof tinderJson.User !== "object") {
    errors.user_missing = {
      message: "User object is missing or invalid",
    };
    return [false, errors];
  }

  // Validate critical User fields
  const criticalUserFields: (keyof typeof tinderJson.User)[] = [
    "birth_date",
    "gender",
    "gender_filter",
    "interested_in",
    "age_filter_min",
    "age_filter_max",
  ];

  for (const field of criticalUserFields) {
    if (!tinderJson.User[field]) {
      console.warn(`⚠️  User.${field} is missing`);
    }
  }

  // Validate birth_date
  if (!tinderJson.User.birth_date) {
    errors.user_birth_date = {
      message: "No birth_date detected in User object",
      user: tinderJson.User,
    };
  } else if (!Number.isFinite(Date.parse(tinderJson.User.birth_date))) {
    errors.user_birth_date = {
      message: "birth_date is invalid",
    };
  }

  // Validate or infer create_date
  if (!tinderJson.User.create_date) {
    const appOpens = Object.keys(tinderJson.Usage.app_opens).sort();
    const earliestDate = appOpens[0];
    if (earliestDate) {
      // REVIEW(provider assumption): older Tinder exports can omit account
      // creation time. The earliest observed app-open day is a conservative
      // upper bound, not the true signup instant. It is retained only because
      // the profile column is currently required; period metrics use observed
      // usage dates and must not treat this inferred value as source evidence.
      tinderJson.User.create_date = earliestDate;
      console.warn(
        "create_date was missing, inferred from earliest app open:",
        earliestDate,
      );
    } else {
      errors.user_create_date = {
        message: "No create_date detected",
        user: tinderJson.User,
        usageDayCount: Object.keys(tinderJson.Usage.app_opens).length,
        appOpens: Object.values(tinderJson.Usage.app_opens).reduce(
          (sum, val) => sum + val,
          0,
        ),
      };
    }
  } else if (!Number.isFinite(Date.parse(tinderJson.User.create_date))) {
    errors.user_create_date = {
      message: "create_date is invalid",
    };
  }

  if (Object.keys(errors).length === 0) {
    return [true, {}];
  } else {
    return [false, errors];
  }
}

/**
 * Safely extract Spotify connection status from User object
 * Handles both old format { spotify_connected: boolean } and new format {}
 */
function getSpotifyConnectionStatus(spotify: unknown): boolean {
  // Older exports carry { spotify_connected: boolean }; newer ones send {}.
  return isRecord(spotify) && spotify.spotify_connected === true;
}

function sanitizeCountry(
  value: unknown,
): string | { code: string } | undefined {
  if (typeof value === "string") return value;
  if (
    value &&
    typeof value === "object" &&
    "code" in value &&
    typeof value.code === "string"
  ) {
    return { code: value.code };
  }
  return undefined;
}

/** "You" is the uploader; any other author label is the match. */
const rawReactionSchema = z.object({
  emoji: z.string().min(1).max(32),
  count: z.number().int().min(0).max(1000),
  by: z.array(z.string()),
});

/**
 * Keep each reaction's emoji, count and reacting side. Reactor labels
 * ("You", "Match N") become "user" or "match" like `from`. Malformed entries
 * are dropped rather than failing the upload.
 */
function anonymizedReactions(
  reactions: unknown,
): { reactions: TinderMessageReaction[] } | undefined {
  if (!Array.isArray(reactions)) return undefined;
  const kept = reactions.flatMap((reaction): TinderMessageReaction[] => {
    const parsed = rawReactionSchema.safeParse(reaction);
    if (!parsed.success) return [];
    return [
      {
        emoji: parsed.data.emoji,
        count: parsed.data.count,
        by: parsed.data.by.map(tinderMessageSenderFromRaw),
      },
    ];
  });
  return kept.length > 0 ? { reactions: kept } : undefined;
}

export function tinderMessageSenderFromRaw(from: string): "user" | "match" {
  return from === "You" ? "user" : "match";
}

/**
 * Build the exact public-blob contract from known analytical inputs.
 *
 * REVIEW(provider assumption): profile photo URLs and prompt text are public
 * Tinder-profile content when photo sharing is enabled. Provider IDs,
 * filenames, timestamps, verification metadata, and future photo fields are
 * deliberately excluded because the insights pipeline does not need them.
 */
function createAnonymizedTinderData(
  tinderJson: FullTinderDataParsed,
  createDateInferred: boolean,
): AnonymizedTinderDataJSON {
  const userWithCountry = tinderJson.User as FullTinderDataParsed["User"] & {
    country?: unknown;
  };
  const activeTime = tinderJson.User.active_time;
  // REVIEW(provider assumption): exports before late 2026 hold only the
  // uploader's messages, so every `from` is "You" and the export says nothing
  // about whether matches replied. Senders are recorded only when the export
  // holds at least one message from a match; otherwise rows stay unknown.
  const isTwoSidedExport = tinderJson.Messages.some((match) =>
    match.messages.some(
      (message) => tinderMessageSenderFromRaw(message.from) === "match",
    ),
  );

  const candidate = {
    Usage: {
      app_opens: tinderJson.Usage.app_opens,
      swipes_likes: tinderJson.Usage.swipes_likes,
      swipes_passes: tinderJson.Usage.swipes_passes,
      superlikes: tinderJson.Usage.superlikes,
      matches: tinderJson.Usage.matches,
      messages_sent: tinderJson.Usage.messages_sent,
      messages_received: tinderJson.Usage.messages_received,
    },
    User: {
      ...(typeof activeTime === "string"
        ? { active_time: activeTime }
        : undefined),
      age_filter_max: tinderJson.User.age_filter_max,
      age_filter_min: tinderJson.User.age_filter_min,
      birth_date: tinderJson.User.birth_date,
      create_date: tinderJson.User.create_date,
      create_date_inferred: createDateInferred,
      gender: tinderJson.User.gender,
      gender_filter: tinderJson.User.gender_filter,
      interested_in: tinderJson.User.interested_in,
      bio: tinderJson.User.bio,
      city:
        typeof tinderJson.User.city === "string"
          ? tinderJson.User.city
          : tinderJson.User.city
            ? {
                name: tinderJson.User.city.name,
                region: tinderJson.User.city.region,
              }
            : undefined,
      education: tinderJson.User.education,
      jobs: tinderJson.User.jobs?.map((job) => ({
        company: job.company
          ? {
              displayed: job.company.displayed,
              name: job.company.name,
            }
          : undefined,
        title: job.title
          ? { displayed: job.title.displayed, name: job.title.name }
          : undefined,
      })),
      schools: tinderJson.User.schools?.map((school) => ({
        displayed: school.displayed,
        name: school.name,
      })),
      user_interests: tinderJson.User.user_interests,
      sexual_orientations: tinderJson.User.sexual_orientations,
      descriptors: tinderJson.User.descriptors?.map((descriptor) => ({
        name: descriptor.name,
        choices: descriptor.choices,
        visibility: descriptor.visibility,
      })),
      instagram: !!tinderJson.User.instagram,
      spotify: getSpotifyConnectionStatus(tinderJson.User.spotify),
      country: sanitizeCountry(userWithCountry.country),
    },
    Messages: tinderJson.Messages.map((match) => ({
      match_id: match.match_id,
      // Late-2026 exports carry both sides of a conversation. Keep every
      // message with its direction only; the "Match N" author label is
      // dropped.
      messages: match.messages.map((message) => ({
        to: message.to,
        ...(isTwoSidedExport
          ? { sender: tinderMessageSenderFromRaw(message.from) }
          : undefined),
        message: message.message,
        sent_date: message.sent_date,
        type: message.type,
        fixed_height: message.fixed_height,
        ...(typeof message.gif_description === "string" &&
        message.gif_description.length <= 500
          ? { gif_description: message.gif_description }
          : undefined),
        ...anonymizedReactions(message.reactions),
      })),
    })),
    Photos: isNewPhotoFormat(tinderJson.Photos)
      ? tinderJson.Photos.map((photo) => ({
          type: photo.type,
          url: photo.url,
          prompt_text: photo.prompt_text,
        }))
      : tinderJson.Photos,
  };

  return parseWithoutOddFields(
    anonymizedTinderDataSchema,
    candidate,
    optionalTinderField,
  );
}

/**
 * Usage days are renamed to plain dates while parsing, so the raw day maps
 * would look like unknown fields.
 */
function withoutUsageDays(parsedJson: unknown): unknown {
  if (!isRecord(parsedJson) || !isRecord(parsedJson.Usage)) return parsedJson;
  const otherUsage = Object.fromEntries(
    Object.entries(parsedJson.Usage).filter(
      ([key]) => !Object.hasOwn(anonymizedUsageSchema.shape, key),
    ),
  );
  return { ...parsedJson, Usage: otherUsage };
}

/**
 * Extract and anonymize Tinder data from JSON string
 */
export async function extractTinderData(
  jsonString: string,
): Promise<SwipestatsProfilePayload> {
  try {
    const parsedJson: unknown = JSON.parse(jsonString);
    let tinderJson: FullTinderDataParsed;
    try {
      tinderJson = parseWithoutOddFields(
        fullTinderDataSchema,
        parsedJson,
        optionalTinderField,
      );
    } catch (error) {
      if (!(error instanceof z.ZodError)) throw error;
      const issue = error.issues[0];
      throw new Error(
        `Tinder data validation failed: ${issue?.path.join(".") || "unknown"}: ${issue?.message ?? "invalid export data"}`,
      );
    }
    const createDateInferred = !tinderJson.User.create_date;

    const [jsonDataIsValid, invalidKeysAndValues] =
      isValidTinderJson(tinderJson);

    if (!jsonDataIsValid) {
      console.error("Tinder data is invalid", invalidKeysAndValues);
      const errorDetails = Object.entries(invalidKeysAndValues)
        .map(([key, value]) => `${key}: ${value.message}`)
        .join(", ");
      throw new Error(`Tinder data validation failed: ${errorDetails}`);
    }

    // Log format detection for debugging
    const isNewFormat = isNewPhotoFormat(tinderJson.Photos);
    console.log(
      `Tinder data format: ${isNewFormat ? "NEW (2025+)" : "OLD (pre-2025)"}`,
    );

    // Log data quality metrics
    console.log("\n📊 Data Quality Summary:");
    console.log(
      `  - Usage days: ${Object.keys(tinderJson.Usage.app_opens).length}`,
    );
    console.log(`  - Total matches: ${tinderJson.Messages.length}`);
    console.log(
      `  - Photos: ${Array.isArray(tinderJson.Photos) ? tinderJson.Photos.length : "unknown"}`,
    );

    // Log presence of optional/new fields
    const optionalFields = [
      "SocialGraph",
      "ReportContent",
      "Tailor",
      "ShareMyDate",
      "RoomsAndInteractions",
      "SwipeParty",
      "StudentVerifications",
    ];

    const presentOptionalFields = optionalFields.filter(
      (field) => field in tinderJson,
    );

    if (presentOptionalFields.length > 0) {
      console.log(
        `  - Optional fields present: ${presentOptionalFields.join(", ")}`,
      );
    }

    // Log Spotify connection
    if (tinderJson.Spotify) {
      const spotifyConnected =
        typeof tinderJson.Spotify === "object" &&
        "spotify_connected" in tinderJson.Spotify &&
        tinderJson.Spotify.spotify_connected;
      console.log(`  - Spotify connected: ${spotifyConnected ? "Yes" : "No"}`);
    }

    // The fields we use come from an allowlist. Everything else is kept apart
    // under `extra`, without personal fields, so files can be read again later.
    const allowlisted = createAnonymizedTinderData(
      tinderJson,
      createDateInferred,
    );
    const anonymizedTinderJson = withExtras(
      withoutUsageDays(parsedJson),
      allowlisted,
    );

    const profileId =
      await deriveTinderProfileIdFromExport(anonymizedTinderJson);

    const swipestatsProfilePayload: SwipestatsProfilePayload = {
      tinderId: profileId,
      anonymizedTinderJson,
    };

    return swipestatsProfilePayload;
  } catch (error) {
    console.error("Tinder data extraction failed", error);
    // Re-throw the original error to preserve the validation details
    if (error instanceof Error) {
      throw error;
    }
    throw new Error("Something went wrong with profile extraction");
  }
}
