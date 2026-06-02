import { expect, test } from "bun:test";
import { MemoryRepoFS, detectLanguages, discoverApps } from "../src/index";

test("detectLanguages reads languages from manifest files", () => {
  const fs = new MemoryRepoFS({
    "package.json": "{}",
    "src/main.py": "print(1)",
    "pyproject.toml": "[project]\nname='x'",
  });
  expect(detectLanguages(fs)).toEqual(["javascript", "python", "typescript"]);
});

test("detectLanguages covers rust, go, java, ruby manifests", () => {
  expect(detectLanguages(new MemoryRepoFS({ "Cargo.toml": "" }))).toEqual(["rust"]);
  expect(detectLanguages(new MemoryRepoFS({ "go.mod": "" }))).toEqual(["go"]);
  expect(detectLanguages(new MemoryRepoFS({ "pom.xml": "" }))).toEqual(["java"]);
  expect(detectLanguages(new MemoryRepoFS({ "build.gradle": "" }))).toEqual(["java"]);
  expect(detectLanguages(new MemoryRepoFS({ "Gemfile": "" }))).toEqual(["ruby"]);
  expect(detectLanguages(new MemoryRepoFS({ "requirements.txt": "" }))).toEqual(["python"]);
});

test("detectLanguages returns empty for a repo with no manifest", () => {
  expect(detectLanguages(new MemoryRepoFS({ "notes.txt": "hi" }))).toEqual([]);
});

test("discoverApps treats a single root manifest as one root app", () => {
  const fs = new MemoryRepoFS({ "package.json": "{}", "src/x.ts": "" });
  expect(discoverApps(fs)).toEqual([{ name: "root", root: "" }]);
});

test("discoverApps finds one app per sub-manifest in a monorepo", () => {
  const fs = new MemoryRepoFS({
    "packages/api/package.json": "{}",
    "packages/web/package.json": "{}",
    "packages/worker/Cargo.toml": "",
  });
  expect(discoverApps(fs)).toEqual([
    { name: "packages/api", root: "packages/api" },
    { name: "packages/web", root: "packages/web" },
    { name: "packages/worker", root: "packages/worker" },
  ]);
});

test("discoverApps reports both root and sub-manifests when both exist", () => {
  const fs = new MemoryRepoFS({
    "package.json": "{}",
    "services/auth/go.mod": "",
  });
  expect(discoverApps(fs)).toEqual([
    { name: "root", root: "" },
    { name: "services/auth", root: "services/auth" },
  ]);
});

test("discoverApps returns empty when there is no manifest at all", () => {
  expect(discoverApps(new MemoryRepoFS({ "README.md": "# x" }))).toEqual([]);
});
