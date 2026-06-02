import { expect, test } from "bun:test";
import { MemoryRepoFS, rollup, scoreRepo } from "../src/index";

function l1Repo(): MemoryRepoFS {
  return new MemoryRepoFS({ "package.json": "{}", "README.md": "# x", ".gitignore": "dist" });
}

function l2Repo(): MemoryRepoFS {
  return new MemoryRepoFS({
    "package.json": JSON.stringify({ scripts: { build: "tsc", test: "x" } }),
    "README.md": "# x",
    ".gitignore": "dist",
    "bun.lock": "",
    "tests/a.test.ts": "",
  });
}

test("rollup floors the average level across repos", () => {
  const reports = [scoreRepo(l1Repo()), scoreRepo(l2Repo())];
  // mean index = (0 + 1) / 2 = 0.5 -> floor index 0 -> L1
  expect(rollup(reports).avgLevelFloor).toBe("L1");
});

test("rollup reports pctToNext per repo", () => {
  const reports = [scoreRepo(l1Repo())];
  const out = rollup(reports);
  expect(out.perRepo).toHaveLength(1);
  expect(out.perRepo[0]?.level).toBe("L1");
  // The L1 repo passes none of L2's three criteria yet.
  expect(out.perRepo[0]?.pctToNext).toBe(0);
});

test("pctToNext reflects partial progress toward the next level", () => {
  // L1 repo that already has a lockfile (1 of L2's 3 criteria) -> 1/3 of the way to L2.
  const fs = new MemoryRepoFS({ "package.json": "{}", "README.md": "# x", ".gitignore": "dist", "bun.lock": "" });
  const out = rollup([scoreRepo(fs)]);
  expect(out.perRepo[0]?.level).toBe("L1");
  expect(out.perRepo[0]?.pctToNext).toBeCloseTo(1 / 3, 5);
});

test("an empty portfolio rolls up to the L1 floor", () => {
  expect(rollup([]).avgLevelFloor).toBe("L1");
  expect(rollup([]).perRepo).toEqual([]);
});
