# repo-readiness

Score a code repository's **agent-readiness maturity** by scanning its files.

`repo-readiness` reads a repo as a tree of paths and asks, per app, a set of
yes/no questions ("criteria") grouped onto a gated ladder from **L1 Functional**
to **L5 Autonomous**. Lower levels ask *"can a human build and test this?"*;
higher levels ask *"can an **agent** orient itself, find work, run it safely, and
trust the result without a human in the loop?"*. The output is a level, a
per-criterion breakdown with one-line rationales, and a short list of the
highest-impact gaps to fix next.

It is a building block of the **cube** AI-native-organization platform (operator
tooling / maturity scorecard). It has no runtime dependencies and abstracts the
filesystem, so it runs against in-memory fixtures or a real checkout.

## Install

```sh
bun install
```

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

## How scoring works

- **Apps.** An *app* is any directory that owns a build manifest (`package.json`,
  `pyproject.toml`, `Cargo.toml`, `go.mod`, …). A single root manifest is one app;
  manifests under subdirectories make it a monorepo with one app each. A repo with
  no manifest is still scored as a single root app (it simply fails L1's
  `build.manifest`).
- **The gated ladder.** For each app, criteria are grouped by level. A level
  counts only if at least **80%** of its checks pass. An app's level is the
  highest rung it reached *without skipping* — the moment a rung falls below the
  gate, climbing stops, even if a higher rung happens to pass.
- **Repo level = the floor across its apps.** A repo is only as autonomous as its
  weakest buildable unit.
- **Action items** are the failing criteria on the first rung that blocked
  progress, ranked lowest-blocking-level first and capped at three.

## The ladder

| Level | Theme | Example criteria |
|-------|-------|------------------|
| **L1 Functional** | A human can build and run it | build manifest, README, `.gitignore` |
| **L2 Reproducible** | Anyone gets the same build; commands are explicit | build script/target, lockfile, test suite or test command |
| **L3 Guarded** | Style and quality are enforced, not just possible | linter config, CI, no committed secrets |
| **L4 Agent-legible** | An agent can orient and find work unaided | agent guide (`AGENTS.md`/`CLAUDE.md`), issue/PR/contribution templates, config/env contract |
| **L5 Autonomous** | The repo trusts machine verdicts enough to merge | devcontainer/Docker/Nix, pre-commit hooks, `CODEOWNERS` |

Pillars span the ladder: Build, Docs, Testing, Style/Validation, Dev-env,
Observability, Security, Task-discovery.

## API

| Export | Purpose |
|--------|---------|
| `scoreRepo(fs, opts?)` | Score a repo; returns a `ReadinessReport`. |
| `rollup(reports)` | Portfolio view: floored average level + `pctToNext` per repo. |
| `ReportStore(path)` | Append-only JSONL store of reports (`save`, `list`). |
| `CRITERIA`, `LEVELS` | The criterion set and the ordered level list. |
| `detectLanguages(fs)`, `discoverApps(fs)` | Manifest-based language/app detection. |
| `MemoryRepoFS`, `NodeRepoFS`, `walk` | Filesystem abstraction over fixtures or a real checkout. |

## Development

```sh
bun install
bun test          # run the suite
bun run typecheck # tsc --noEmit
```

## License

Apache-2.0 © Vlad Bordei <bordeivlad@gmail.com>
