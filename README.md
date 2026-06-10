<p align="center">
  <img src="docs/hero.svg" alt="repo-readiness — Agent readability benchmark and scoring metric dashboard." width="900">
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-bf7d2a" alt="Apache-2.0"></a>
  <img src="https://img.shields.io/badge/language-TypeScript-37708f" alt="TypeScript">
  <img src="https://img.shields.io/badge/status-active-4d8759" alt="Active">
  <img src="https://img.shields.io/badge/platform-cube--platform-6a5a8c" alt="Cube Platform">
</p>

<p align="center"><i>Agent readability benchmark and scoring metric dashboard.</i></p>

---

## Overview

Audit suite grading code repositories on AI readability (Levels L1 through L5) based on schema presence, mocks, and contract boundaries.

## Usage

```ts
import { scoreRepo, NodeRepoFS, MemoryRepoFS, rollup, ReportStore } from "repo-readiness";

// Score a real checkout.
const report = scoreRepo(new NodeRepoFS("/path/to/repo"), {
  repoUrl: "https://github.com/acme/widget",
});
console.log(report.level);        // e.g. "L2"
console.log(report.actionItems);  // top 3 gaps on the first blocking rung

// Or score an in-memory fixture (no disk).
scoreRepo(new MemoryRepoFS({
  "package.json": JSON.stringify({ scripts: { build: "tsc", test: "bun test" } }),
  "README.md": "# app",
  ".gitignore": "dist",
}));

// Roll up a portfolio: where the floor sits and how close each repo is to its next rung.
const portfolio = rollup([report /*, ...*/]);
console.log(portfolio.avgLevelFloor); // floored mean level across repos
console.log(portfolio.perRepo);       // [{ level, pctToNext }, ...]

// Persist reports as append-only JSONL history.
const store = new ReportStore("./reports.jsonl");
store.save(report);
store.list(); // every report ever saved, in insertion order
```

## Part of the Cube Platform

This repository is a building block of the **Vollko cube platform** — a polyrepo architecture for building AI-native organizations. It links with sibling modules:
- [`cube-spine`](../cube-spine) — canonical events & transcripts
- [`cube-runtime`](../cube-runtime) — loop cognition runtime
- [`cube-fabric`](../cube-fabric) — cross-process bus transport

---
Apache-2.0 · Vlad Bordei <vlad@vollko.com> · https://github.com/p-vbordei
