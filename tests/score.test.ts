import { expect, test } from "bun:test";
import { MemoryRepoFS, scoreRepo } from "../src/index";

// L1's three criteria are build.manifest, docs.readme, devenv.gitignore. The gate is 80%,
// and 2/3 = 0.67 < 0.8, so reaching L1 requires all three.

test("a repo passing all of L1 reaches at least L1", () => {
  const fs = new MemoryRepoFS({
    "package.json": "{}",
    "README.md": "# app",
    ".gitignore": "node_modules",
  });
  const report = scoreRepo(fs);
  expect(report.level).toBe("L1");
  expect(report.apps["root"]?.level).toBe("L1");
});

test("a repo failing L1 (no README, no gitignore) drops below L1's gate but is reported L1 floor", () => {
  const fs = new MemoryRepoFS({ "package.json": "{}" }); // 1/3 of L1 passes
  const report = scoreRepo(fs);
  // The ladder never reports below L1; failing L1 leaves the repo at the L1 floor with
  // L1 action items naming the gaps.
  expect(report.level).toBe("L1");
  expect(report.actionItems.length).toBeGreaterThan(0);
  expect(report.actionItems.join(" ")).toContain("README");
});

test("the ladder gates: passing L1 and L2 but failing L3 caps the repo at L2", () => {
  const fs = new MemoryRepoFS({
    // L1
    "package.json": JSON.stringify({ scripts: { build: "tsc", test: "bun test" } }),
    "README.md": "# app",
    ".gitignore": "dist",
    // L2 (build.script + test script via package.json; lockfile + test dir below)
    "bun.lock": "",
    "tests/a.test.ts": "",
    // L3 deliberately absent: no linter, no CI, no secrets-clean is fine but linter/CI missing
  });
  const report = scoreRepo(fs);
  expect(report.level).toBe("L2");
  // Action items come from the blocking rung (L3).
  expect(report.actionItems.some((i) => i.includes("L3"))).toBe(true);
});

test("a fully-equipped repo climbs to L5", () => {
  const fs = new MemoryRepoFS({
    // L1
    "package.json": JSON.stringify({ scripts: { build: "tsc", test: "bun test" } }),
    "README.md": "# app",
    ".gitignore": "dist",
    // L2
    "bun.lock": "",
    "tests/a.test.ts": "",
    // L3
    ".eslintrc.json": "{}",
    ".github/workflows/ci.yml": "on: push",
    // L4
    "AGENTS.md": "# agent guide",
    "CONTRIBUTING.md": "# contributing",
    ".env.example": "TOKEN=",
    // L5
    "Dockerfile": "FROM node",
    ".pre-commit-config.yaml": "repos: []",
    "CODEOWNERS": "* @owner",
  });
  const report = scoreRepo(fs);
  expect(report.level).toBe("L5");
  expect(report.actionItems).toEqual([]);
});

test("overall level is the floor across apps in a monorepo", () => {
  const fs = new MemoryRepoFS({
    ".gitignore": "dist",
    // strong app -> L2
    "packages/api/package.json": JSON.stringify({ scripts: { build: "tsc", test: "x" } }),
    "packages/api/README.md": "# api",
    "packages/api/bun.lock": "",
    "packages/api/tests/a.test.ts": "",
    // weak app -> fails L1 (no README)
    "packages/web/package.json": "{}",
  });
  const report = scoreRepo(fs);
  expect(report.apps["packages/api"]?.level).toBe("L2");
  expect(report.apps["packages/web"]?.level).toBe("L1");
  expect(report.level).toBe("L1"); // floor
});

test("actionItems are limited to the top three, lowest blocking level first", () => {
  const fs = new MemoryRepoFS({ "package.json": "{}" }); // many L1 gaps
  const report = scoreRepo(fs);
  expect(report.actionItems.length).toBeLessThanOrEqual(3);
  expect(report.actionItems[0]).toContain("L1");
});

test("repoUrl is threaded into the report when provided", () => {
  const fs = new MemoryRepoFS({ "package.json": "{}", "README.md": "", ".gitignore": "" });
  const report = scoreRepo(fs, { repoUrl: "https://example.com/x" });
  expect(report.repoUrl).toBe("https://example.com/x");
});

test("a repo with no manifest is still scored as a root app failing build.manifest", () => {
  const report = scoreRepo(new MemoryRepoFS({ "notes.txt": "hi" }));
  expect(report.apps["root"]).toBeDefined();
  expect(report.apps["root"]?.perCriterion["build.manifest"]?.n).toBe(0);
  expect(report.level).toBe("L1");
});
