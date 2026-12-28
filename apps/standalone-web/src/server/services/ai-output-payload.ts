import { normalizeGeneratedCopy } from "@/lib/ai/copy-style";
import type {
  AiOutputPayload,
  DatingLifeRoastResult,
  ProfileRoastResult,
  StatsRoastResult,
} from "@/server/db/schema";

/**
 * Typed readers for `ai_output.output`. The column holds the payload union
 * (`kind` and `output` are separate columns, so Drizzle cannot correlate
 * them). Callers select rows by `kind`; these readers narrow the payload by
 * its shape and return display-ready copy (`normalizeGeneratedCopy`).
 *
 * The `...OrNull` readers suit public share surfaces that must render a
 * fallback instead of failing; the plain readers throw, because a payload
 * that does not match its kind is corrupt data.
 */

/** The payload of a `tinder_roast` / `hinge_roast` row, or null. */
export function statsRoastOrNull(
  output: AiOutputPayload,
): StatsRoastResult | null {
  return "roastLines" in output ? normalizeGeneratedCopy(output) : null;
}

/** The payload of a `profile_roast` row, or null. */
export function profileRoastOrNull(
  output: AiOutputPayload,
): ProfileRoastResult | null {
  return "overall" in output ? normalizeGeneratedCopy(output) : null;
}

/** The payload of a `tinder_roast` / `hinge_roast` row. */
export function readStatsRoast(output: AiOutputPayload): StatsRoastResult {
  const result = statsRoastOrNull(output);
  if (!result) throw new Error("ai_output payload is not a stats roast");
  return result;
}

/** The payload of a `profile_roast` row. */
export function readProfileRoast(output: AiOutputPayload): ProfileRoastResult {
  const result = profileRoastOrNull(output);
  if (!result) throw new Error("ai_output payload is not a profile roast");
  return result;
}

/** The payload of a `dating_life_roast` row. */
export function readDatingLifeRoast(
  output: AiOutputPayload,
): DatingLifeRoastResult {
  if (!("strongestPhotos" in output)) {
    throw new Error("ai_output payload is not a dating life roast");
  }
  return normalizeGeneratedCopy(output);
}
