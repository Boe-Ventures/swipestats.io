import { deepStrictEqual } from "node:assert";
import { parseArgs } from "node:util";
import { mkdir, writeFile } from "node:fs/promises";
import {
  textProfileSchema,
  type Conversation,
} from "@/lib/research/anonymization/conversation";
import { profileHints } from "@/lib/research/anonymization/hints";
import { createMessageRedactor } from "@/lib/research/anonymization/codex-redactor";

// Small manual experiment, not a benchmark. Optional private input is read-only;
// results stay in the private output directory and never write to the database.
const { values } = parseArgs({
  args: process.argv.slice(2),
  options: {
    input: { type: "string" },
    output: {
      type: "string",
      default: "temp/text-redaction/changed-message-test",
    },
  },
});
const cases = [
  [
    "My insta is sample_user2, my snap is sample_user",
    "My insta is [INSTAGRAM_HANDLE], my snap is [SNAPCHAT_HANDLE]",
  ],
  [
    "😀 email me test@example.com, again test@example.com",
    "😀 email me [EMAIL], again [EMAIL]",
  ],
  [
    "Hi Ana! I live in Bristol and the ticket cost $50.",
    "Hi Ana! I live in Bristol and the ticket cost $50.",
  ],
  ["My full name is Priya Sharma", "My full name is [FULL_NAME]"],
  ["My birthday is 14 March 1997", "My birthday is [DATE_OF_BIRTH]"],
];
const synthetic: Conversation[] = cases.map(([content], i) => ({
  id: `case-${i}`,
  messages: [
    {
      id: `message-${i}`,
      content: content!,
      order: 0,
      sentDate: "2026-11-30",
      messageType: "TEXT",
    },
  ],
}));
synthetic.push({
  id: "cross-message",
  messages: [
    {
      id: "context-question",
      content: "My instagram is",
      order: 0,
      sentDate: "2026-11-30",
      messageType: "TEXT",
    },
    {
      id: "context-answer",
      content: "another_sample_42",
      order: 1,
      sentDate: "2026-11-30",
      messageType: "TEXT",
    },
  ],
});
const conversations = values.input
  ? textProfileSchema.shape.conversations.parse(
      JSON.parse(await Bun.file(values.input).text()),
    )
  : synthetic;
const output = values.output;
await mkdir(output, { recursive: true, mode: 0o700 });
const result = await createMessageRedactor(
  output,
  undefined,
  profileHints(conversations),
).redactBatch(conversations);
if (!values.input) {
  deepStrictEqual(
    result.redacted.slice(0, cases.length).map((c) => c.messages[0]!.content),
    cases.map((c) => c[1]),
  );
  deepStrictEqual(
    result.redacted.at(-1)!.messages.map((m) => m.content),
    ["My instagram is", "[INSTAGRAM_HANDLE]"],
  );
  const crossMessage = synthetic.at(-1)!;
  const windowResult = await createMessageRedactor(output).redactBatch(
    [{ ...crossMessage, messages: crossMessage.messages.slice(1) }],
    [{ ...crossMessage, messages: crossMessage.messages.slice(0, 1) }],
  );
  deepStrictEqual(
    windowResult.redacted[0]!.messages.map((m) => m.content),
    ["[INSTAGRAM_HANDLE]"],
  );
}
await writeFile(
  `${output}/review.json`,
  JSON.stringify({ source: conversations, sanitized: result.redacted }),
  { mode: 0o600 },
);
console.log(
  JSON.stringify({
    conversations: conversations.length,
    changedMessages: conversations.reduce(
      (n, c, i) =>
        n +
        c.messages.filter(
          (m, j) => m.content !== result.redacted[i]!.messages[j]!.content,
        ).length,
      0,
    ),
    caching: false,
    expectedSyntheticOutputsPassed: !values.input,
    databaseWrites: 0,
  }),
);
