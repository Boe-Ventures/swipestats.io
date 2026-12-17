import path from "node:path";
import type { createTextStore } from "@/server/services/research/store";
import {
  prepareProfile,
  researchConversation,
  type TextCohortMember,
} from "@/lib/research/anonymization/receipts";
import {
  TEXT_PIPELINE,
  COMPATIBLE_PIPELINE_DIGESTS,
} from "@/lib/research/anonymization/policy";
import {
  attachResearchMessages,
  writeDatasetLines,
} from "@/lib/research/dataset/messages";

export async function exportDataset(
  store: ReturnType<typeof createTextStore>,
  members: TextCohortMember[],
  output: string,
  dataset?: string,
) {
  const before = await store.preflight(members);
  let conversations = 0,
    messages = 0;
  async function* supplement() {
    yield {
      type: "manifest",
      schema: "swipestats-message-supplement-v2",
      identifiers: "Existing profile, match and message IDs",
      profiles: members.length,
      pipeline: TEXT_PIPELINE,
      acceptedReceiptPipelines: COMPATIBLE_PIPELINE_DIGESTS,
      createdAt: new Date().toISOString(),
      scope: "Stored outgoing messages only; not both sides of a chat",
    };
    for (const member of members) {
      yield {
        type: "profile",
        profileId: member.sourceId,
        provider: member.provider,
      };
      const profile = prepareProfile(await store.profile(member));
      for (const row of profile.rows) {
        const result = researchConversation(
          member,
          row.source,
          row.sanitized,
          row.receipt,
          profile.hints,
        );
        yield result;
        conversations++;
        messages += result.messages.length;
      }
    }
    if (conversations !== before.conversations || messages !== before.messages)
      throw new Error(
        "Cohort changed during export; rerun against a stable processed cohort",
      );
    yield {
      type: "summary",
      profiles: members.length,
      conversations,
      messages,
    };
  }
  const filename = path.join(
    output,
    dataset ? "dataset-with-messages.jsonl.gz" : "messages.jsonl.gz",
  );
  if (dataset) await attachResearchMessages(dataset, supplement(), filename);
  else await writeDatasetLines(filename, supplement());
  console.log(
    JSON.stringify({
      profiles: members.length,
      conversations,
      messages,
      file: filename,
    }),
  );
}
