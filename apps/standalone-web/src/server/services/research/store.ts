import { neon, neonConfig, Pool } from "@neondatabase/serverless";
import ws from "ws";
import {
  digest,
  COMPATIBLE_PIPELINE_DIGESTS,
} from "@/lib/research/anonymization/policy";
import { z } from "zod";
import { RESEARCH_PROVIDERS } from "@/lib/research/record-id";
import {
  textProfileSchema,
  type Conversation,
} from "@/lib/research/anonymization/conversation";
import type {
  TextCohortMember,
  TextRedactionReceipt,
} from "@/lib/research/anonymization/receipts";

const conversationSchema = textProfileSchema.shape.conversations.element;
const rowSchema = z.object({
  id: z.string(),
  receipt: z.unknown(),
  messages: z.array(
    conversationSchema.shape.messages.element.extend({
      sanitized: z.string().nullable(),
    }),
  ),
});
export type StoredConversation = {
  source: Conversation;
  sanitized: Conversation | null;
  receipt: unknown;
};
function parseRow(row: unknown): StoredConversation {
  const parsed = rowSchema.parse(row);
  return {
    source: {
      id: parsed.id,
      messages: parsed.messages.map(({ sanitized: _sanitized, ...m }) => m),
    },
    sanitized: parsed.messages.some((m) => m.sanitized === null)
      ? null
      : {
          id: parsed.id,
          messages: parsed.messages.map(({ sanitized, ...m }) => ({
            ...m,
            content: sanitized!,
          })),
        },
    receipt: parsed.receipt,
  };
}
/** Where each app's profiles are, and the column on `match` that owns a chat. */
const SOURCES = {
  TINDER: {
    table: "tinder_profile",
    id: "tinder_id",
    column: "tinder_profile_id",
  },
  HINGE: { table: "hinge_profile", id: "hinge_id", column: "hinge_profile_id" },
  RAYA: { table: "raya_profile", id: "raya_id", column: "raya_profile_id" },
};
export function createTextStore(connectionString: string) {
  neonConfig.fetchFunction = (
    input: Parameters<typeof fetch>[0],
    init?: Parameters<typeof fetch>[1],
  ) => fetch(input, { ...init, signal: AbortSignal.timeout(60000) });
  const sql = neon(connectionString);
  const proxy = process.env.HTTPS_PROXY ?? process.env.https_proxy;
  // The DOM constructor type hides Bun's proxy overload.
  function ProxyWebSocket(url: string, protocols?: string | string[]) {
    const options: Bun.WebSocketOptions = { protocols, proxy };
    const socket: unknown = Reflect.construct(WebSocket, [url, options]);
    if (!(socket instanceof WebSocket)) throw new Error("Invalid proxy socket");
    return socket;
  }
  neonConfig.webSocketConstructor =
    proxy && typeof Bun !== "undefined" ? ProxyWebSocket : ws;
  const pool = new Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 15000,
    query_timeout: 60000,
  });
  const ownerColumn = ({ provider }: TextCohortMember) =>
    SOURCES[provider].column;
  // REVIEW(privacy): only the uploader's messages enter research text. Rows
  // written by the match (late-2026 two-sided exports) stay out until the
  // owner decides the dataset may carry them. Unknown rows predate sender
  // tracking and keep their existing treatment.
  const uploaderMessage = `msg.sender <> 'match'`;
  // Tinder exports hold both sides since 8 July 2026. For an account that
  // uploaded since then, a row with an unknown sender may be the match's, so
  // the whole conversation stays out until the sender backfill settles it.
  const senderSettled = `NOT (
    EXISTS (SELECT 1 FROM message held WHERE held.match_id=m.id AND held.sender='unknown')
    AND EXISTS (SELECT 1 FROM tinder_profile p
      JOIN original_anonymized_file f ON f.user_id=p.user_id
      WHERE p.tinder_id=m.tinder_profile_id AND f.data_provider='TINDER'
        AND f.created_at >= '2026-07-08'))`;
  const messageAggregate = `jsonb_agg(jsonb_build_object(
    'id', msg.id, 'content', msg.content, 'sanitized', msg.content_sanitized,
    'order', msg."order", 'sentDate', msg.sent_date_raw, 'messageType', msg.message_type
    ) ORDER BY msg."order", msg.id)`;
  const selection = `m.id, m.text_redaction AS receipt, coalesce(${messageAggregate}
    FILTER (WHERE msg.id IS NOT NULL), '[]'::jsonb) AS messages`;
  return {
    close: () => pool.end(),
    /** Profiles with pending chats whose owner uploaded on or after `since`. */
    async pendingMembers(since: string): Promise<TextCohortMember[]> {
      // Starts from the profiles, so each one only looks up its own chats.
      const rows = await sql(
        RESEARCH_PROVIDERS.map((provider) => {
          const { table, id, column } = SOURCES[provider];
          return `SELECT '${provider}' AS provider, owner.${id} AS "sourceId" FROM ${table} owner
          WHERE EXISTS (SELECT 1 FROM original_anonymized_file f
            WHERE f.user_id=owner.user_id AND f.created_at >= $2 AND f.data_provider::text='${provider}')
          AND EXISTS (SELECT 1 FROM match m WHERE m.${column}=owner.${id} AND ${senderSettled}
            AND (coalesce(m.text_redaction->>'pipeline', '') <> ALL($1::text[])
              OR EXISTS (SELECT 1 FROM message msg WHERE msg.match_id=m.id AND ${uploaderMessage} AND msg.content_sanitized IS NULL)))`;
        }).join(" UNION ALL "),
        [COMPATIBLE_PIPELINE_DIGESTS, since],
      );
      return z
        .array(
          z.object({
            provider: z.enum(RESEARCH_PROVIDERS),
            sourceId: z.string(),
          }),
        )
        .parse(rows)
        .sort((a, b) =>
          `${a.provider}:${a.sourceId}`.localeCompare(
            `${b.provider}:${b.sourceId}`,
          ),
        );
    },
    async preflight(members: TextCohortMember[]) {
      const totals = {
        profiles: 0,
        conversations: 0,
        nonemptyConversations: 0,
        messages: 0,
        unsanitized_messages: 0,
      };
      // Bound requests as well as results, including fixed cohorts.
      for (let offset = 0; offset < members.length; offset += 100) {
        const selectedMembers = members
          .slice(offset, offset + 100)
          .map(({ sourceId, provider }) => ({ sourceId, provider }));
        const rows = await sql(
          `WITH members AS (
        SELECT * FROM jsonb_to_recordset($1::jsonb) AS x("sourceId" text, provider text)
      ), selected AS (
        ${RESEARCH_PROVIDERS.map((provider) => `SELECT m.id FROM members x JOIN match m ON m.${SOURCES[provider].column}=x."sourceId" WHERE x.provider='${provider}' AND ${senderSettled}`).join(" UNION ALL ")}
      ) SELECT
        (SELECT count(*)::int FROM members x WHERE ${RESEARCH_PROVIDERS.map((provider) => `(x.provider='${provider}' AND EXISTS(SELECT 1 FROM ${SOURCES[provider].table} p WHERE p.${SOURCES[provider].id}=x."sourceId"))`).join(" OR ")}) AS profiles,
        count(DISTINCT m.id)::int AS conversations, count(msg.id)::int AS messages,
        count(DISTINCT m.id) FILTER (WHERE msg.id IS NOT NULL)::int AS "nonemptyConversations",
        count(msg.id) FILTER (WHERE msg.content_sanitized IS NULL)::int AS unsanitized_messages
      FROM selected m LEFT JOIN message msg ON msg.match_id=m.id AND ${uploaderMessage}`,
          [JSON.stringify(selectedMembers)],
        );
        const result = z
          .object({
            profiles: z.number(),
            conversations: z.number(),
            nonemptyConversations: z.number(),
            messages: z.number(),
            unsanitized_messages: z.number(),
          })
          .parse(rows[0]);
        totals.profiles += result.profiles;
        totals.conversations += result.conversations;
        totals.nonemptyConversations += result.nonemptyConversations;
        totals.messages += result.messages;
        totals.unsanitized_messages += result.unsanitized_messages;
      }
      if (totals.profiles !== members.length)
        throw new Error("Cohort members missing from selected database");
      return totals;
    },
    async *pages(
      member: TextCohortMember,
      after = "",
    ): AsyncGenerator<StoredConversation[]> {
      let rows;
      try {
        rows = await sql(
          // Aggregate by match through its message index. A broad join can make
          // Postgres scan every message in the database for just one profile.
          `SELECT m.id, m.text_redaction AS receipt,
            coalesce((SELECT ${messageAggregate} FROM message msg WHERE msg.match_id=m.id AND ${uploaderMessage}), '[]'::jsonb) AS messages
          FROM match m WHERE ${ownerColumn(member)}=$1 AND m.id>$2 AND ${senderSettled} ORDER BY m.id`,
          [member.sourceId, after],
        );
      } catch (error) {
        const cause =
          error instanceof Error && "sourceError" in error
            ? error.sourceError
            : error;
        console.warn(
          JSON.stringify({
            event: "profile-fetch-fallback",
            reason: cause instanceof Error ? cause.name : "database-error",
          }),
        );
        while (true) {
          const page = await this.page(member, after);
          if (!page.length) return;
          yield page;
          after = page.at(-1)!.source.id;
        }
      }
      const parsed = rows.map(parseRow);
      if (parsed.length) yield parsed;
    },
    // A repeat can straddle a fallback page or the resume cursor.
    async profile(member: TextCohortMember) {
      const rows: StoredConversation[] = [];
      for await (const page of this.pages(member))
        for (const row of page) rows.push(row);
      return rows;
    },
    async page(
      member: TextCohortMember,
      after: string,
    ): Promise<StoredConversation[]> {
      // IDs are keyset-paginated; one joined statement gives a consistent source
      // and receipt snapshot. Never aggregate a whole profile into one response.
      for (let attempt = 0; ; attempt++) {
        try {
          const rows = await sql(
            `WITH batch AS (SELECT * FROM match m WHERE ${ownerColumn(member)}=$1 AND m.id>$2 AND ${senderSettled} ORDER BY m.id LIMIT 32)
        SELECT ${selection} FROM batch m LEFT JOIN message msg ON msg.match_id=m.id AND ${uploaderMessage}
        GROUP BY m.id, m.text_redaction ORDER BY m.id`,
            [member.sourceId, after],
          );
          return rows.map(parseRow);
        } catch (error) {
          const sourceError =
            error instanceof Error && "sourceError" in error
              ? error.sourceError
              : error;
          if (
            !(sourceError instanceof Error) ||
            sourceError.name !== "TimeoutError" ||
            attempt >= 3
          )
            throw error;
          const delayMs = 1000 * 2 ** attempt;
          // Retry only this read, retaining the same member and page cursor.
          // Do not log the query, source text, or connection credentials.
          console.warn(
            `Database page read timed out; retry ${attempt + 1}/3 in ${delayMs}ms`,
          );
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    },
    async saveBatch(
      member: TextCohortMember,
      entries: { sanitized: Conversation; receipt: TextRedactionReceipt }[],
    ) {
      if (!entries.length) return;
      for (const { sanitized, receipt } of entries)
        if (digest(sanitized) !== receipt.outputDigest)
          throw new Error("Sanitized output does not match receipt");
      const messages = entries.flatMap(({ sanitized }) =>
        sanitized.messages.map((message) => ({
          id: message.id,
          match_id: sanitized.id,
          content: message.content,
        })),
      );
      const receipts = entries.map(({ sanitized, receipt }) => ({
        id: sanitized.id,
        receipt,
      }));
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        // This is an offline materialization. The exporter checks source and
        // output digests before releasing text; no source reread is needed here.
        // Keep text and receipts atomic so a failed page can simply be retried.
        const updatedMessages = await client.query(
          `UPDATE message m SET content_sanitized=x.content
          FROM jsonb_to_recordset($1::jsonb) AS x(id text, match_id text, content text), match owner
          WHERE m.id=x.id AND m.match_id=x.match_id AND owner.id=m.match_id
            AND owner.${ownerColumn(member)}=$2`,
          [JSON.stringify(messages), member.sourceId],
        );
        if (updatedMessages.rowCount !== messages.length)
          throw new Error(
            "Message count or ownership changed while saving page",
          );
        const updatedMatches = await client.query(
          `UPDATE match SET text_redaction=x.receipt
          FROM jsonb_to_recordset($1::jsonb) AS x(id text, receipt jsonb)
          WHERE match.id=x.id AND match.${ownerColumn(member)}=$2`,
          [JSON.stringify(receipts), member.sourceId],
        );
        if (updatedMatches.rowCount !== entries.length)
          throw new Error(
            "Conversation count or ownership changed while saving page",
          );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
  };
}
