import { randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { rename, rm } from "node:fs/promises";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";
import { resolve } from "node:path";
import { z } from "zod";
import { ID_FIELDS, RESEARCH_PROVIDERS } from "../record-id";
import { profileHints, unresolved } from "../anonymization/hints";

const provider = z.enum(RESEARCH_PROVIDERS);
const profileRow = z.looseObject({
  provider: provider.optional(),
  type: z.literal("profile"),
  profile: z.looseObject({
    tinderId: z.string().min(1).optional(),
    hingeId: z.string().min(1).optional(),
    rayaId: z.string().min(1).optional(),
  }),
  conversationCount: z.number().int().min(0).optional(),
  matchCount: z
    .union([z.number(), z.string()])
    .refine((n) => Number.isInteger(Number(n)) && Number(n) >= 0),
});
// The same stored ID can occur in different apps. Older Tinder files omit provider.
function profileKey({ provider, profile }: z.infer<typeof profileRow>) {
  const apps = RESEARCH_PROVIDERS.filter(
    (app) => profile[ID_FIELDS[app].id] !== undefined,
  );
  const [app] = apps;
  if (!app || apps.length !== 1 || (provider && provider !== app))
    throw new Error("Expected one profile ID matching the provider");
  return `${app}:${profile[ID_FIELDS[app].id]}`;
}
const conversation = z.object({
  type: z.literal("conversation"),
  profileId: z.string(),
  provider,
  conversationId: z.string(),
  kept: z.array(z.string()).optional(),
  messages: z.array(
    z.object({
      messageId: z.string(),
      content: z.string(),
      order: z.number(),
      sentDate: z.string(),
      messageType: z.string(),
    }),
  ),
});

export async function* readDatasetLines(
  filename: string,
): AsyncGenerator<unknown> {
  const file = createReadStream(filename);
  const input = filename.endsWith(".gz") ? file.pipe(createGunzip()) : file;
  // Forward file errors through the decompressor as well.
  file.on("error", (error) => input.destroy(error));
  const lines = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of lines) if (line.trim()) yield JSON.parse(line);
  } finally {
    lines.close();
    input.destroy();
    file.destroy();
  }
}

export async function writeDatasetLines(
  filename: string,
  rows: AsyncIterable<unknown>,
) {
  const partial = `${filename}.${randomUUID()}.partial`;
  try {
    await pipeline(
      Readable.from(
        (async function* () {
          for await (const row of rows) yield `${JSON.stringify(row)}\n`;
        })(),
      ),
      createGzip(),
      createWriteStream(partial, { flags: "wx", mode: 0o600 }),
    );
    await rename(partial, filename);
  } catch (error) {
    await rm(partial, { force: true });
    throw error;
  }
}

/** The quantitative rows fit in memory; message text streams one profile at a time.
 * Input must be the sanitized supplement, never the private raw preprocessing file.
 */
export async function* mergeMessageDataset(
  dataset: AsyncIterable<unknown>,
  supplement: AsyncIterable<unknown>,
): AsyncGenerator<unknown> {
  const profiles = new Map<string, z.infer<typeof profileRow>>();
  const headers: Record<string, unknown>[] = [];
  const footers: Record<string, unknown>[] = [];
  for await (const value of dataset) {
    const row = z.record(z.string(), z.unknown()).parse(value);
    if (row.type === "profile") {
      const parsed = profileRow.parse(row);
      const id = profileKey(parsed);
      if (profiles.has(id)) throw new Error("Duplicate dataset profile");
      if ("matches" in row)
        throw new Error("Expected a quantitative dataset without messages");
      profiles.set(id, parsed);
    } else if (row.type === "metadata") {
      headers.push({
        ...row,
        includesMessageContent: true,
        messageContent: "anonymized",
        messageScope: "stored outgoing messages",
      });
    } else if (row.type === "citation") footers.push(row);
    else throw new Error("Unsupported quantitative dataset record");
  }
  if (!profiles.size || headers.length !== 1)
    throw new Error("Missing dataset profiles or metadata");
  const profileCount = profiles.size;
  for (const row of headers) yield row;
  let current: z.infer<typeof profileRow> | undefined;
  let currentKey: string | undefined;
  let matches: {
    match: { id: string };
    messages: {
      id: string;
      content: string;
      order: number;
      sentDate: string;
      messageType: string;
    }[];
  }[] = [];
  let matchIds = new Set<string>();
  const decisions = new Map<string, string[]>();
  let conversations = 0,
    messages = 0,
    manifest = false,
    summary = false;
  const finishProfile = () => {
    // Files before version 1.1 are Tinder only, where the two are the same.
    if (
      !current ||
      matches.length !==
        (current.conversationCount ?? Number(current.matchCount))
    )
      throw new Error(
        "Message coverage does not match the quantitative profile",
      );
    const hints = profileHints(matches);
    for (const item of matches)
      if (unresolved(item, hints, decisions.get(item.match.id)))
        throw new Error(
          "Research export blocked: unresolved review candidates in supplement",
        );
    decisions.clear();
    return { ...current, matches };
  };
  for await (const value of supplement) {
    const row = z.record(z.string(), z.unknown()).parse(value);
    if (summary) throw new Error("Unexpected records after supplement summary");
    if (row.type === "manifest") {
      if (
        manifest ||
        row.schema !== "swipestats-message-supplement-v2" ||
        row.profiles !== profileCount
      )
        throw new Error(
          "Expected a complete v2 sanitized supplement for this dataset",
        );
      manifest = true;
      continue;
    }
    if (!manifest) throw new Error("Missing sanitized supplement manifest");
    if (row.type === "profile") {
      if (current) yield finishProfile();
      if (typeof row.profileId !== "string")
        throw new Error("Expected an existing profile ID");
      currentKey = `${provider.parse(row.provider)}:${row.profileId}`;
      current = profiles.get(currentKey);
      if (!current) throw new Error("Unknown or repeated supplement profile");
      profiles.delete(currentKey);
      matches = [];
      matchIds = new Set();
    } else if (row.type === "conversation") {
      const item = conversation.parse(row);
      if (
        !current ||
        `${item.provider}:${item.profileId}` !== currentKey ||
        matchIds.has(item.conversationId)
      )
        throw new Error(
          "Conversation belongs to another profile or is duplicated",
        );
      matchIds.add(item.conversationId);
      if (item.kept) decisions.set(item.conversationId, item.kept);
      const ids = item.messages.map((m) => m.messageId);
      if (new Set(ids).size !== ids.length)
        throw new Error("Duplicate message ID");
      matches.push({
        match: { id: item.conversationId },
        messages: item.messages.map(({ messageId, ...message }) => ({
          id: messageId,
          ...message,
        })),
      });
      conversations++;
      messages += item.messages.length;
    } else if (row.type === "summary") {
      if (
        row.profiles !== profileCount ||
        row.conversations !== conversations ||
        row.messages !== messages
      )
        throw new Error("Supplement totals do not match its contents");
      summary = true;
    } else throw new Error("Unsupported supplement record");
  }
  if (!summary || profiles.size || !current)
    throw new Error("Incomplete message supplement");
  yield finishProfile();
  for (const row of footers) yield row;
}

export async function attachResearchMessages(
  dataset: string,
  supplement: AsyncIterable<unknown>,
  output: string,
) {
  if (resolve(dataset) === resolve(output))
    throw new Error("Output must not overwrite the input dataset");
  await writeDatasetLines(
    output,
    mergeMessageDataset(readDatasetLines(dataset), supplement),
  );
}
