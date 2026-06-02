import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MemoryRepoFS, ReportStore, scoreRepo } from "../src/index";

function tmpFile(): string {
  return join(mkdtempSync(join(tmpdir(), "readiness-")), "reports.jsonl");
}

test("ReportStore round-trips reports through disk", () => {
  const path = tmpFile();
  const store = new ReportStore(path);
  const report = scoreRepo(new MemoryRepoFS({ "package.json": "{}", "README.md": "", ".gitignore": "" }), {
    repoUrl: "https://example.com/a",
  });
  store.save(report);

  // Reopen from disk and confirm the saved report survives serialization.
  const reopened = new ReportStore(path).list();
  expect(reopened).toHaveLength(1);
  expect(reopened[0]?.repoUrl).toBe("https://example.com/a");
  expect(reopened[0]?.level).toBe("L1");
  expect(reopened[0]?.apps["root"]?.perCriterion["build.manifest"]?.n).toBe(1);
});

test("ReportStore appends across saves without losing prior reports", () => {
  const path = tmpFile();
  const store = new ReportStore(path);
  store.save(scoreRepo(new MemoryRepoFS({ "package.json": "{}" }), { repoUrl: "a" }));
  store.save(scoreRepo(new MemoryRepoFS({ "package.json": "{}" }), { repoUrl: "b" }));
  expect(store.list().map((r) => r.repoUrl)).toEqual(["a", "b"]);
});

test("a fresh ReportStore on an empty path lists nothing", () => {
  expect(new ReportStore(tmpFile()).list()).toEqual([]);
});
