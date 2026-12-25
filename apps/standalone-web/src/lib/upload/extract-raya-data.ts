import { z } from "zod";

import type {
  RayaMessage,
  AnonymizedRayaDataJSON,
  RayaArchiveFiles,
  RayaDailyUsage,
  SwipestatsRayaProfilePayload,
} from "@/lib/interfaces/RayaDataJSON";
import { createSHA256Hash } from "@/lib/utils/hash";

import { maskText, withExtras } from "./saved-extras";

const REQUIRED_FILES = [
  "user.json",
  "matches.json",
  "messages.json",
  "social_likes_dislikes.json",
] as const;

function findFile(files: RayaArchiveFiles, baseName: string): string | null {
  const entry = Object.entries(files).find(
    ([name]) => name.split("/").pop()?.toLowerCase() === baseName,
  );
  return entry?.[1] ?? null;
}

function parseFile(files: RayaArchiveFiles, baseName: string): unknown {
  const content = findFile(files, baseName);
  if (!content) throw new Error(`Missing required Raya file: ${baseName}`);

  try {
    return JSON.parse(content);
  } catch {
    throw new Error(`Could not parse Raya file: ${baseName}`);
  }
}

/** Cosmetic profile text: anything that is not a string reads as absent. */
const optionalText = z.string().nullish().catch(null);

/** The parts of Raya's user.json we read. Names never leave this module. */
const rayaUserSchema = z.object(
  {
    birth_date: z
      .string()
      .refine((value) => value.length > 0 && !Number.isNaN(Date.parse(value)), {
        error: "Invalid Raya date in birth_date",
      }),
    // The page asks for a gender the file leaves out.
    gender: optionalText,
    email_address: z
      .string({ error: "Raya user.json is missing email_address" })
      .min(1, { error: "Raya user.json is missing email_address" }),
    occupation: optionalText,
    instagram_username: optionalText,
    residence_location: optionalText,
    company_name: optionalText,
    company: optionalText,
    status: optionalText,
    website: optionalText,
    profile_image: optionalText,
    slideshow_images: z
      .array(z.object({ url: optionalText }))
      .nullish()
      .catch(null),
  },
  { error: "Raya user.json is invalid" },
);
type RayaUser = z.infer<typeof rayaUserSchema>;

const rayaSwipeSchema = z.object({
  user: z.string().nullish(),
  liked: z.boolean(),
  swiped_at: z.string().min(1),
});
const rayaMatchSchema = z.object({
  match_type: z.string(),
  created_at: z.string().min(1),
});
const rayaMessageSchema = z.looseObject({
  sender: z.string().nullish(),
  created_at: z.string().min(1),
  body: optionalText,
  text: optionalText,
  message: optionalText,
  content: optionalText,
});

/** The files of the export we don't read yet, by name. */
function unreadFiles(files: RayaArchiveFiles): Record<string, unknown> {
  const unread: Record<string, unknown> = {};
  for (const [path, content] of Object.entries(files)) {
    const file = path.split("/").pop()?.toLowerCase() ?? "";
    if (REQUIRED_FILES.some((name) => name === file)) continue;
    try {
      unread[file.replace(/\.json$/, "")] = JSON.parse(content);
    } catch {
      // Nothing on the page depends on these files.
    }
  }
  return unread;
}

function parseUser(files: RayaArchiveFiles): RayaUser {
  const result = rayaUserSchema.safeParse(parseFile(files, "user.json"));
  if (!result.success) {
    throw new Error(
      result.error.issues[0]?.message ?? "Raya user.json is invalid",
    );
  }
  return result.data;
}

function parseRecords<T>(
  files: RayaArchiveFiles,
  fileName: string,
  schema: z.ZodType<T>,
): T[] {
  const value = parseFile(files, fileName);
  if (!Array.isArray(value)) {
    throw new Error(`Raya ${fileName} must contain an array`);
  }
  return value.map((record: unknown) => {
    const result = schema.safeParse(record);
    if (!result.success) {
      throw new Error(`Raya ${fileName} has an invalid record`);
    }
    return result.data;
  });
}

function assertDate(value: string, field: string): void {
  if (!value || Number.isNaN(Date.parse(value))) {
    throw new Error(`Invalid Raya date in ${field}`);
  }
}

function incrementDaily(
  daily: Map<string, RayaDailyUsage>,
  timestamp: string,
  field: "likes" | "passes" | "matches" | "messagesSent",
): RayaDailyUsage {
  assertDate(timestamp, field);
  const date = timestamp.slice(0, 10);
  const row = daily.get(date) ?? {
    date,
    likes: 0,
    passes: 0,
    matches: 0,
    messagesSent: 0,
  };
  row[field] += 1;
  daily.set(date, row);
  return row;
}

function collectPhotos(user: RayaUser): string[] {
  const urls = [
    user.profile_image,
    ...(user.slideshow_images?.map((image) => image.url) ?? []),
  ];
  return [...new Set(urls.filter((url): url is string => !!url))];
}

/**
 * Parse a Raya GDPR archive and remove direct identifiers in the browser.
 *
 * Raya currently exports messages without a recipient or conversation ID, so
 * only the uploader's own messages are kept, with contact details removed.
 * Files we don't read yet stay in the saved file only, under `extra`, for a
 * later import. Names, email, Instagram username, contacts, places, and
 * swipe-user IDs never enter the anonymized payload.
 */
export async function extractRayaData(
  files: RayaArchiveFiles,
): Promise<SwipestatsRayaProfilePayload> {
  for (const fileName of REQUIRED_FILES) {
    if (!findFile(files, fileName)) {
      throw new Error(`Missing required Raya file: ${fileName}`);
    }
  }

  const user = parseUser(files);
  const matches = parseRecords(files, "matches.json", rayaMatchSchema);
  const messages = parseRecords(files, "messages.json", rayaMessageSchema);
  const ownMessages: RayaMessage[] = [];
  const unreadMessageFields: unknown[] = [];
  const swipes = parseRecords(
    files,
    "social_likes_dislikes.json",
    rayaSwipeSchema,
  );

  const daily = new Map<string, RayaDailyUsage>();

  for (const swipe of swipes) {
    const day = incrementDaily(
      daily,
      swipe.swiped_at,
      swipe.liked ? "likes" : "passes",
    );
    if (swipe.liked) {
      (day.likeTimes ??= []).push(
        Math.floor(Date.parse(swipe.swiped_at) / 1000),
      );
    }
  }

  for (const match of matches) {
    if (match.match_type === "MATCHED") {
      incrementDaily(daily, match.created_at, "matches");
    }
  }

  const selfUserIds = new Set(
    swipes.flatMap((swipe) => (swipe.user ? [swipe.user] : [])),
  );
  for (const message of messages) {
    // Current Raya exports identify the uploader as the same opaque user ID in
    // swipe and message records. Ignore any other senders rather than guessing
    // that a received message was sent by the uploader.
    if (message.sender && selfUserIds.has(message.sender)) {
      incrementDaily(daily, message.created_at, "messagesSent");
      const {
        created_at,
        body,
        text,
        message: line,
        content,
        ...rest
      } = message;
      const written = body || text || line || content;
      if (!written) continue;
      ownMessages.push({ sent_at: created_at, content: maskText(written) });
      unreadMessageFields.push(rest);
    }
  }

  const usage = [...daily.values()].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  const [firstDay] = usage;
  const lastDay = usage.at(-1);
  if (!firstDay || !lastDay) {
    throw new Error("Raya archive contains no activity");
  }

  const summary = usage.reduce(
    (total, day) => ({
      likes: total.likes + day.likes,
      passes: total.passes + day.passes,
      matches: total.matches + day.matches,
      messagesSent: total.messagesSent + day.messagesSent,
    }),
    { likes: 0, passes: 0, matches: 0, messagesSent: 0 },
  );

  const normalizedEmail = user.email_address.trim().toLowerCase();
  const rayaId = await createSHA256Hash(`raya-profile:v1:${normalizedEmail}`);
  const read: AnonymizedRayaDataJSON = {
    User: {
      birth_date: user.birth_date,
      gender: user.gender ?? "",
      occupation: user.occupation || undefined,
      residence_location: user.residence_location || undefined,
      company: user.company_name || user.company || undefined,
      status: user.status || undefined,
      instagram_connected: !!user.instagram_username,
      website_connected: !!user.website,
      photos: collectPhotos(user).map((url) => ({ url })),
    },
    Usage: usage,
    Messages: ownMessages,
    Summary: {
      ...summary,
      firstActivityAt: firstDay.date,
      lastActivityAt: lastDay.date,
    },
  };

  const raw = {
    ...unreadFiles(files),
    User: parseFile(files, "user.json"),
    Messages: unreadMessageFields,
  };
  return { rayaId, anonymizedRayaJson: withExtras(raw, read) };
}
