// Scoring is a gated ladder. For each app we group the criteria by level and ask, level by
// level: did this app pass at least 80% of this level's checks? The app's level is the
// highest rung it reached *without skipping* - the moment a rung falls below 80%, climbing
// stops, even if a higher rung happens to pass. The repo's overall level is the floor
// across its apps (a repo is only as autonomous as its weakest buildable unit), and the
// action items are the highest-impact failures on the first rung that blocked progress.

import { CRITERIA, LEVELS, type Criterion, type Level } from "./criteria";
import { discoverApps } from "./detect";
import type { RepoFS } from "./fs";

/** A level counts only if at least this fraction of its criteria pass. */
const GATE = 0.8;

export interface ReadinessReport {
  repoUrl?: string;
  apps: Record<
    string,
    {
      level: Level;
      perCriterion: Record<string, { n: number; m: number; rationale: string }>;
    }
  >;
  level: Level;
  actionItems: string[];
}

function criteriaByLevel(level: Level): Criterion[] {
  return CRITERIA.filter((c) => c.level === level);
}

function levelIndex(level: Level): number {
  return LEVELS.indexOf(level);
}

/** Climb the ladder for one app: return the highest contiguous level passing the gate,
 *  plus the per-criterion results and the first level that blocked further progress. */
function scoreApp(
  fs: RepoFS,
  appRoot: string,
): {
  level: Level;
  perCriterion: Record<string, { n: number; m: number; rationale: string }>;
  blockedAt: Level | null;
} {
  const perCriterion: Record<string, { n: number; m: number; rationale: string }> = {};
  let reached: Level | null = null;
  let blockedAt: Level | null = null;

  for (const level of LEVELS) {
    const criteria = criteriaByLevel(level);
    let passed = 0;
    for (const criterion of criteria) {
      const result = criterion.check(fs, appRoot);
      perCriterion[criterion.id] = {
        n: result.pass ? 1 : 0,
        m: 1,
        rationale: result.rationale,
      };
      if (result.pass) {
        passed += 1;
      }
    }
    const fraction = criteria.length === 0 ? 1 : passed / criteria.length;
    if (fraction >= GATE) {
      reached = level;
    } else {
      blockedAt = level;
      // Record the remaining levels' criteria too, so the report is complete, but stop
      // counting them toward the level.
      for (const remaining of LEVELS.slice(levelIndex(level) + 1)) {
        for (const criterion of criteriaByLevel(remaining)) {
          if (!(criterion.id in perCriterion)) {
            const result = criterion.check(fs, appRoot);
            perCriterion[criterion.id] = { n: result.pass ? 1 : 0, m: 1, rationale: result.rationale };
          }
        }
      }
      break;
    }
  }

  return { level: reached ?? "L1", perCriterion, blockedAt: reached === null ? "L1" : blockedAt };
}

/** Highest-impact failing criteria on the blocking rung, as imperative action items. */
function actionItemsFor(
  fs: RepoFS,
  appRoot: string,
  blockedAt: Level | null,
  perCriterion: Record<string, { n: number; m: number; rationale: string }>,
): string[] {
  if (blockedAt === null) {
    return [];
  }
  const failing = criteriaByLevel(blockedAt).filter((c) => perCriterion[c.id]?.n === 0);
  return failing.map((c) => `[${appRoot === "" ? "root" : appRoot}] ${blockedAt}/${c.pillar}: ${perCriterion[c.id]?.rationale}`);
}

export function scoreRepo(fs: RepoFS, opts?: { repoUrl?: string }): ReadinessReport {
  const discovered = discoverApps(fs);
  // A repo with no manifest still gets scored as a single root "app" so the report is
  // never empty - it simply fails L1's build.manifest.
  const apps = discovered.length > 0 ? discovered : [{ name: "root", root: "" }];

  const reportApps: ReadinessReport["apps"] = {};
  let overall: Level = "L5";
  const allActionItems: string[] = [];

  for (const app of apps) {
    const { level, perCriterion, blockedAt } = scoreApp(fs, app.root);
    reportApps[app.name] = { level, perCriterion };
    if (levelIndex(level) < levelIndex(overall)) {
      overall = level;
    }
    allActionItems.push(...actionItemsFor(fs, app.root, blockedAt, perCriterion));
  }

  // Top 2-3 highest-impact items: lowest blocking level first (those gate everything above).
  const ranked = allActionItems
    .map((item) => ({ item, level: levelIndex((item.match(/\] (L\d)\//)?.[1] as Level) ?? "L1") }))
    .sort((a, b) => a.level - b.level)
    .map((x) => x.item)
    .slice(0, 3);

  return {
    repoUrl: opts?.repoUrl,
    apps: reportApps,
    level: overall,
    actionItems: ranked,
  };
}
