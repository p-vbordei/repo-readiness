import { expect, test } from "bun:test";
import { CRITERIA, MemoryRepoFS, type Criterion } from "../src/index";

function find(id: string): Criterion {
  const c = CRITERIA.find((x) => x.id === id);
  if (!c) {
    throw new Error(`no criterion ${id}`);
  }
  return c;
}

test("build.manifest passes with a manifest, fails without", () => {
  expect(find("build.manifest").check(new MemoryRepoFS({ "package.json": "{}" }), "").pass).toBe(true);
  expect(find("build.manifest").check(new MemoryRepoFS({ "README.md": "" }), "").pass).toBe(false);
});

test("docs.readme detects README in several forms", () => {
  expect(find("docs.readme").check(new MemoryRepoFS({ "README.md": "" }), "").pass).toBe(true);
  expect(find("docs.readme").check(new MemoryRepoFS({ "README.rst": "" }), "").pass).toBe(true);
  expect(find("docs.readme").check(new MemoryRepoFS({ "package.json": "{}" }), "").pass).toBe(false);
});

test("build.script reads a package.json build script or a Makefile", () => {
  const withScript = new MemoryRepoFS({ "package.json": JSON.stringify({ scripts: { build: "tsc" } }) });
  expect(find("build.script").check(withScript, "").pass).toBe(true);
  expect(find("build.script").check(new MemoryRepoFS({ "Makefile": "build:\n\ttsc" }), "").pass).toBe(true);
  const noScript = new MemoryRepoFS({ "package.json": JSON.stringify({ scripts: { test: "x" } }) });
  expect(find("build.script").check(noScript, "").pass).toBe(false);
});

test("build.script tolerates malformed package.json", () => {
  expect(find("build.script").check(new MemoryRepoFS({ "package.json": "{not json" }), "").pass).toBe(false);
});

test("devenv.lockfile detects lockfiles across ecosystems", () => {
  expect(find("devenv.lockfile").check(new MemoryRepoFS({ "bun.lock": "" }), "").pass).toBe(true);
  expect(find("devenv.lockfile").check(new MemoryRepoFS({ "Cargo.lock": "" }), "").pass).toBe(true);
  expect(find("devenv.lockfile").check(new MemoryRepoFS({ "package.json": "{}" }), "").pass).toBe(false);
});

test("testing.suite detects a test dir, a *.test.* file, or a test script", () => {
  expect(find("testing.suite").check(new MemoryRepoFS({ "tests/a.ts": "" }), "").pass).toBe(true);
  expect(find("testing.suite").check(new MemoryRepoFS({ "src/a.test.ts": "" }), "").pass).toBe(true);
  expect(
    find("testing.suite").check(new MemoryRepoFS({ "package.json": JSON.stringify({ scripts: { test: "bun test" } }) }), "").pass,
  ).toBe(true);
  expect(find("testing.suite").check(new MemoryRepoFS({ "src/a.ts": "" }), "").pass).toBe(false);
});

test("style.linter detects eslint and ruff configs", () => {
  expect(find("style.linter").check(new MemoryRepoFS({ ".eslintrc.json": "{}" }), "").pass).toBe(true);
  expect(find("style.linter").check(new MemoryRepoFS({ "ruff.toml": "" }), "").pass).toBe(true);
  expect(find("style.linter").check(new MemoryRepoFS({ "src/a.ts": "" }), "").pass).toBe(false);
});

test("testing.ci detects a CI config", () => {
  expect(find("testing.ci").check(new MemoryRepoFS({ ".github/workflows/ci.yml": "" }), "").pass).toBe(true);
  expect(find("testing.ci").check(new MemoryRepoFS({ ".gitlab-ci.yml": "" }), "").pass).toBe(true);
  expect(find("testing.ci").check(new MemoryRepoFS({ "README.md": "" }), "").pass).toBe(false);
});

test("security.no-secrets fails when a secret file is committed anywhere", () => {
  const leaked = new MemoryRepoFS({ "package.json": "{}", "config/.env": "TOKEN=abc" });
  const res = find("security.no-secrets").check(leaked, "");
  expect(res.pass).toBe(false);
  expect(res.rationale).toContain(".env");
  expect(find("security.no-secrets").check(new MemoryRepoFS({ "package.json": "{}" }), "").pass).toBe(true);
});

test("docs.agents detects AGENTS.md / CLAUDE.md", () => {
  expect(find("docs.agents").check(new MemoryRepoFS({ "AGENTS.md": "" }), "").pass).toBe(true);
  expect(find("docs.agents").check(new MemoryRepoFS({ "CLAUDE.md": "" }), "").pass).toBe(true);
  expect(find("docs.agents").check(new MemoryRepoFS({ "README.md": "" }), "").pass).toBe(false);
});

test("devenv.devcontainer detects devcontainer/Docker/Nix", () => {
  expect(find("devenv.devcontainer").check(new MemoryRepoFS({ ".devcontainer/devcontainer.json": "" }), "").pass).toBe(true);
  expect(find("devenv.devcontainer").check(new MemoryRepoFS({ "Dockerfile": "" }), "").pass).toBe(true);
  expect(find("devenv.devcontainer").check(new MemoryRepoFS({ "flake.nix": "" }), "").pass).toBe(true);
  expect(find("devenv.devcontainer").check(new MemoryRepoFS({ "package.json": "{}" }), "").pass).toBe(false);
});

test("criteria are scoped to an app root", () => {
  const fs = new MemoryRepoFS({ "packages/api/package.json": JSON.stringify({ scripts: { build: "tsc" } }) });
  expect(find("build.script").check(fs, "packages/api").pass).toBe(true);
  expect(find("build.script").check(fs, "").pass).toBe(false); // no root package.json
});

test("every level has criteria and they cover the named pillars", () => {
  const pillars = new Set(CRITERIA.map((c) => c.pillar));
  for (const expected of ["Style/Validation", "Build", "Testing", "Docs", "Dev-env", "Observability", "Security", "Task-discovery"]) {
    expect(pillars.has(expected)).toBe(true);
  }
  for (const level of ["L1", "L2", "L3", "L4", "L5"] as const) {
    expect(CRITERIA.some((c) => c.level === level)).toBe(true);
  }
});
