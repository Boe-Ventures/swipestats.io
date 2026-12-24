// Read the actual nested JSONL (including older profile rows) from stdin.
// A count is a review queue, not a certification or an automatic correction.
import { createInterface } from "node:readline";
import { z } from "zod";
import { hasHints, profileHints } from "@/lib/research/anonymization/hints";

const profile = z.object({
  matches: z.array(
    z.object({
      messages: z.array(
        z.object({ id: z.string().min(1), content: z.string() }),
      ),
    }),
  ),
});
const totals = {
  profiles: 0,
  conversations: 0,
  messages: 0,
  flaggedConversations: 0,
  flaggedMessages: 0,
};
let lineNumber = 0;
for await (const line of createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
})) {
  lineNumber++;
  let row: unknown;
  try {
    row = JSON.parse(line);
  } catch {
    throw new Error("Invalid JSON on line " + lineNumber);
  }
  if (
    typeof row === "object" &&
    row &&
    "type" in row &&
    (row.type === "metadata" || row.type === "citation")
  )
    continue;
  const parsed = profile.safeParse(row);
  if (!parsed.success)
    throw new Error("Expected nested messages on line " + lineNumber);
  const { matches } = parsed.data;
  const hints = profileHints(matches);
  totals.profiles++;
  totals.conversations += matches.length;
  for (const thread of matches) {
    totals.messages += thread.messages.length;
    if (hasHints(thread, hints)) totals.flaggedConversations++;
  }
  totals.flaggedMessages += hints.size;
}
if (!totals.profiles) throw new Error("No profiles supplied");
console.log(JSON.stringify(totals));
