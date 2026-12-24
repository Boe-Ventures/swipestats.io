import path from "node:path";
import type { createTextStore } from "@/server/services/research/store";
import {
  prepareProfile,
  type TextCohortMember,
} from "@/lib/research/anonymization/receipts";

import { REVIEW_VERSION } from "@/lib/research/anonymization/hints";
import { createMessageRedactor } from "@/lib/research/anonymization/codex-redactor";
import { reviewPage } from "@/lib/research/anonymization/pipeline";
import { JevBudget } from "@/lib/research/anonymization/budget";
import {
  JevContextLimitError,
  screenWithBudget,
} from "@/lib/research/anonymization/models/jev";
import { commitAndCheckpoint, loadCursor, saveCursor } from "./cursor";

export async function runWorker(
  store: Pick<ReturnType<typeof createTextStore>, "profile" | "saveBatch">,
  members: TextCohortMember[],
  options: {
    output: string;
    binding: string;
    fixedCohort: boolean;
    maxConversations: number;
    maxTotalConversations: number;
    cap: number;
    apiKey: string;
  },
) {
  const { output, maxConversations, maxTotalConversations, apiKey } = options;
  const cursorFile = path.join(output, "cursor.json");
  const saved = await loadCursor(cursorFile, options.binding);
  const resume =
    options.fixedCohort && saved.reviewVersion === REVIEW_VERSION
      ? saved
      : { ...saved, memberIndex: 0, after: "", visited: 0 };
  let checkpoint = {
    ...resume,
    reviewVersion: REVIEW_VERSION,
    totalLimit: Number.isFinite(maxTotalConversations)
      ? maxTotalConversations
      : null,
    cap: options.cap,
    updatedAt: new Date().toISOString(),
  };
  await saveCursor(cursorFile, checkpoint);
  const budget = new JevBudget(
    checkpoint.jevChargedOrReservedUsd,
    checkpoint.cap,
    async (total) => {
      checkpoint = {
        ...checkpoint,
        jevChargedOrReservedUsd: total,
        updatedAt: new Date().toISOString(),
      };
      await saveCursor(cursorFile, checkpoint);
    },
  );
  if (resume.memberIndex > members.length)
    throw new Error("Resume cursor is outside the cohort");
  console.log(
    JSON.stringify({
      event: "resuming",
      savedConversations: resume.visited,
      profileIndex: resume.memberIndex,
      target: maxTotalConversations,
    }),
  );
  const summary = {
    resumed: resume.visited,
    completed: 0,
    alreadyCurrent: 0,
    screened: 0,
    inlineOversized: 0,
    processedProfiles: resume.memberIndex,
  };
  const visited = () =>
    resume.visited + summary.completed + summary.alreadyCurrent;
  const reachedLimit = () =>
    summary.completed >= maxConversations || visited() >= maxTotalConversations;
  for (
    let memberIndex = resume.memberIndex;
    memberIndex < members.length;
    memberIndex++
  ) {
    if (reachedLimit()) break;
    const member = members[memberIndex]!;
    let after = memberIndex === resume.memberIndex ? resume.after : "";
    const { hints, rows } = prepareProfile(await store.profile(member));
    const redactor = createMessageRedactor(
      path.join(output, "codex-attempts"),
      undefined,
      hints,
    );
    // Preserve database ordering and gather profile clues before resuming.
    const last = after ? rows.findIndex((row) => row.source.id === after) : -1;
    if (after && last < 0)
      throw new Error("Resume position disappeared from the profile");
    for (let offset = last + 1; offset < rows.length; offset += 512) {
      const page = [];
      let remaining = maxConversations - summary.completed;
      const end = Math.min(
        offset + 512,
        rows.length,
        offset + (maxTotalConversations - visited()),
      );
      for (let i = offset; i < end && remaining > 0; i++) {
        const row = rows[i]!;
        page.push(row);
        if (!row.ready) remaining--;
      }
      if (!page.length) break;
      const { writes, screened, alreadyCurrent, inlineOversized } =
        await reviewPage(page, hints, {
          screen: async (source, reviewHints) => {
            try {
              return await screenWithBudget(source, budget, apiKey, {
                hints: reviewHints,
              });
            } catch (error) {
              if (error instanceof JevContextLimitError) return null;
              throw error;
            }
          },
          redactBatch: redactor.redactBatch,
        });
      after = page.at(-1)!.source.id;
      summary.completed += writes.length;
      summary.screened += screened;
      summary.inlineOversized += inlineOversized;
      summary.alreadyCurrent += alreadyCurrent;
      const next = {
        ...checkpoint,
        memberIndex,
        after,
        visited: visited(),
        updatedAt: new Date().toISOString(),
        run: { ...summary },
      };
      await commitAndCheckpoint(
        () => store.saveBatch(member, writes),
        cursorFile,
        next,
      );
      checkpoint = next;
      console.log(
        JSON.stringify({
          event: "committed",
          visited: checkpoint.visited,
          jevChargedOrReservedUsd: checkpoint.jevChargedOrReservedUsd,
          ...summary,
        }),
      );
      if (reachedLimit()) break;
    }
    if (!reachedLimit()) {
      summary.processedProfiles++;
      checkpoint = {
        ...checkpoint,
        memberIndex: memberIndex + 1,
        after: "",
        updatedAt: new Date().toISOString(),
        run: { ...summary },
      };
      await saveCursor(cursorFile, checkpoint);
    }
  }
  console.log(
    JSON.stringify({
      event: "finished",
      visited: checkpoint.visited,
      jevChargedOrReservedUsd: checkpoint.jevChargedOrReservedUsd,
      ...summary,
    }),
  );
}
