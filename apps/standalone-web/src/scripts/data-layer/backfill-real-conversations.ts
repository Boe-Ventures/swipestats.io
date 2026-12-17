import { and, eq, isNotNull, isNull, or, sql } from "drizzle-orm";

import { db } from "@/server/db";
import { profileMetaTable } from "@/server/db/schema";
import { estimateClassifierCost } from "@/server/services/real-conversations/classifier";
import {
  estimateRealConversationsForMeta,
  loadThreadSources,
  planThreads,
  requestRealConversationEstimates,
} from "@/server/services/real-conversations/real-conversations.service";

import {
  getFlagValue,
  getIntegerFlag,
  hasFlag,
  printHeading,
  printJson,
  printRows,
} from "./utils";

/**
 * Backfill AI "real conversation" estimates for profiles that predate the
 * feature (profile_meta.real_conversations_status IS NULL) or that FAILED.
 *
 *   bun run data-layer:backfill-real-conversations -- [--provider ALL|TINDER|HINGE] [--limit 20] [--json]
 *   bun run data-layer:backfill-real-conversations -- --apply --confirm-host <database host> [--limit 20]
 *
 * The default is a dry run: it reads messages, plans the work and prices it,
 * but makes no model call and writes nothing. --apply requires the operator
 * to type the database host, so a copied command cannot silently target
 * another database. Do not run --apply against production without release
 * authorization: it sends redacted outgoing message text to Anthropic.
 */

type Provider = "ALL" | "TINDER" | "HINGE";

function parseProvider(): Provider {
  const raw = (getFlagValue("--provider") ?? "ALL").toUpperCase();
  if (raw !== "ALL" && raw !== "TINDER" && raw !== "HINGE") {
    throw new Error("--provider must be ALL, TINDER, or HINGE.");
  }
  return raw;
}

function databaseHost(): string {
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured.");
  return new URL(url).hostname;
}

async function main() {
  const provider = parseProvider();
  const limit = getIntegerFlag("--limit") ?? 20;
  const apply = hasFlag("--apply");
  const json = hasFlag("--json");
  const host = databaseHost();

  if (apply) {
    if (process.env.VERCEL_ENV === "production") {
      throw new Error("Refusing --apply inside a production deployment.");
    }
    if (getFlagValue("--confirm-host") !== host) {
      throw new Error(
        `--apply needs --confirm-host matching the configured database host (${host}).`,
      );
    }
  }

  const providerFilter =
    provider === "TINDER"
      ? isNotNull(profileMetaTable.tinderProfileId)
      : provider === "HINGE"
        ? isNotNull(profileMetaTable.hingeProfileId)
        : sql`true`;
  const candidates = await db
    .select({
      id: profileMetaTable.id,
      tinderProfileId: profileMetaTable.tinderProfileId,
      hingeProfileId: profileMetaTable.hingeProfileId,
    })
    .from(profileMetaTable)
    .where(
      and(
        providerFilter,
        sql`${profileMetaTable.conversationsWithMessages} > 0`,
        or(
          isNull(profileMetaTable.realConversationsStatus),
          eq(profileMetaTable.realConversationsStatus, "FAILED"),
        ),
      ),
    )
    .orderBy(sql`${profileMetaTable.computedAt} DESC`)
    .limit(limit);

  const now = new Date();
  const plans = [];
  for (const candidate of candidates) {
    const profileProvider = candidate.tinderProfileId ? "TINDER" : "HINGE";
    const profileId = candidate.tinderProfileId ?? candidate.hingeProfileId;
    if (!profileId) continue;
    const sources = await loadThreadSources(profileProvider, profileId);
    const plan = planThreads(sources, now);
    const cost = estimateClassifierCost(
      plan.needsModel.map((entry, index) => ({
        id: `t${index + 1}`,
        ...entry.thread,
      })),
    );
    plans.push({
      metaId: candidate.id,
      provider: profileProvider,
      messagedThreads: sources.length,
      ruleVerdicts: plan.changed.length,
      reusedVerdicts: plan.reused,
      modelThreads: plan.needsModel.length,
      messages: sources.reduce(
        (sum, source) => sum + source.messages.length,
        0,
      ),
      modelCalls: cost.calls,
      estimatedUsd: Number(cost.usd.toFixed(4)),
    });
  }

  const totals = plans.reduce(
    (sum, plan) => ({
      profiles: sum.profiles + 1,
      messages: sum.messages + plan.messages,
      modelThreads: sum.modelThreads + plan.modelThreads,
      estimatedUsd: sum.estimatedUsd + plan.estimatedUsd,
    }),
    { profiles: 0, messages: 0, modelThreads: 0, estimatedUsd: 0 },
  );

  const results: unknown[] = [];
  if (apply) {
    await requestRealConversationEstimates(plans.map((plan) => plan.metaId));
    for (const plan of plans) {
      const result = await estimateRealConversationsForMeta({
        metaId: plan.metaId,
      });
      results.push({ metaId: plan.metaId, ...result });
    }
  }

  const report = {
    mode: apply ? "apply" : "dry-run",
    host,
    provider,
    totals: { ...totals, estimatedUsd: Number(totals.estimatedUsd.toFixed(4)) },
    profiles: plans,
    results,
  };
  if (json) {
    printJson(report);
    return;
  }
  printHeading(`Real conversations backfill (${report.mode})`);
  printRows([
    ["Database host", host],
    ["Provider", provider],
    ["Profiles", totals.profiles],
    ["Outgoing messages", totals.messages],
    ["Threads needing the model", totals.modelThreads],
    ["Estimated model cost (USD)", report.totals.estimatedUsd],
  ]);
  for (const plan of plans) {
    console.log(
      `  ${plan.metaId} ${plan.provider}: ${plan.messagedThreads} messaged, ${plan.ruleVerdicts} by rule, ${plan.reusedVerdicts} reused, ${plan.modelThreads} to model (${plan.modelCalls} calls, about ${plan.estimatedUsd} USD)`,
    );
  }
  if (apply) printJson(results);
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
