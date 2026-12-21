/**
 * Re-run published SwipeRank seasons under the current eligibility rule.
 * Prints a preview by default; `--confirm-write` rebuilds facts, publishes a
 * new edition per stale season and archives the editions it replaces.
 * `--all` republishes every season, not only the stale ones.
 */

import { republishTinderSwipeRankSeasons } from "@/server/services/swipe-rank/republish.service";

async function main() {
  const args = process.argv.slice(2);
  const result = await republishTinderSwipeRankSeasons({
    write: args.includes("--confirm-write"),
    all: args.includes("--all"),
  });
  for (const season of result.periods) {
    console.log(
      JSON.stringify({
        kind: season.period.kind,
        start: season.period.start,
        from: season.previousEligibilityVersion,
        previousFieldSize: season.previousFieldSize,
        fieldSize: season.fieldSize,
        matchesExceedLikes: season.matchesExceedLikes,
        struckElsewhere: season.struckElsewhere,
        archivedSnapshots: season.archivedSnapshots,
      }),
    );
  }
  console.log(
    JSON.stringify({
      write: result.write,
      eligibilityVersion: result.eligibilityVersion,
      seasons: result.periods.length,
      matchesExceedLikes: result.periods.reduce(
        (total, season) => total + season.matchesExceedLikes,
        0,
      ),
      struckElsewhere: result.periods.reduce(
        (total, season) => total + season.struckElsewhere,
        0,
      ),
      ...("buildId" in result ? { buildId: result.buildId } : {}),
    }),
  );
  if (!result.write && result.periods.length > 0) {
    console.log("Preview only. Pass --confirm-write to republish.");
  }
}

if (import.meta.main) {
  main().then(
    () => process.exit(0),
    (error) => {
      console.error(error);
      process.exit(1);
    },
  );
}
