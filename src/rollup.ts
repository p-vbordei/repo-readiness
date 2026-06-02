// Across a portfolio of repos, two questions matter: where does the floor sit (the worst
// repo caps how far you can standardize tooling), and how close is each repo to its next
// rung (so you can pick the cheapest wins). pctToNext is the share of the *next* level's
// criteria the repo's apps already pass - a repo at L2 that already passes 2 of 3 L3 checks
// is 67% of the way to L3, a one-PR away signal. A repo at the top rung reports 100%.

import { CRITERIA, LEVELS, type Level } from "./criteria";
import type { ReadinessReport } from "./score";

function levelIndex(level: Level): number {
  return LEVELS.indexOf(level);
}

/** Average level across reports, floored to a Level (a portfolio is reported at the rung
 *  its mean lands on, rounding down - you don't claim a level you're only partway to). */
function avgFloor(reports: ReadinessReport[]): Level {
  if (reports.length === 0) {
    return "L1";
  }
  const mean = reports.reduce((sum, r) => sum + levelIndex(r.level), 0) / reports.length;
  return LEVELS[Math.floor(mean)] as Level;
}

/** Share of the next level's criteria already satisfied by a report's apps. */
function pctToNext(report: ReadinessReport): number {
  const next = LEVELS[levelIndex(report.level) + 1];
  if (next === undefined) {
    return 1; // already at the top rung
  }
  const nextCriteria = CRITERIA.filter((c) => c.level === next).map((c) => c.id);
  if (nextCriteria.length === 0) {
    return 1;
  }
  // Average pass-rate of the next level's criteria across the report's apps.
  const apps = Object.values(report.apps);
  if (apps.length === 0) {
    return 0;
  }
  let total = 0;
  for (const app of apps) {
    const passed = nextCriteria.filter((id) => app.perCriterion[id]?.n === 1).length;
    total += passed / nextCriteria.length;
  }
  return total / apps.length;
}

export function rollup(reports: ReadinessReport[]): {
  avgLevelFloor: Level;
  perRepo: { level: Level; pctToNext: number }[];
} {
  return {
    avgLevelFloor: avgFloor(reports),
    perRepo: reports.map((r) => ({ level: r.level, pctToNext: pctToNext(r) })),
  };
}
