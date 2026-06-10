# repo-readiness — agent capsule

Agent readability benchmark: score a code repository's AI-readiness maturity (L1-L5) by scanning its files.

- **Family:** app
- **Public surface:** `scoreRepo`, `rollup`, `ReportStore`, `NodeRepoFS`, `MemoryRepoFS`, `walk`, `detectLanguages`, `discoverApps`, `CRITERIA`, `LEVELS`, `type RepoFS`, `type ReadinessReport`, `type Criterion`, `type Level`, `type App`
- **Seams & fakes:** `RepoFS` interface (`read(path) → string`, `walk() → string[]`) — `MemoryRepoFS` is the Fake-of-record (in-memory fixture map); `NodeRepoFS` is the real disk adapter.
- **Invariants:** `scoreRepo` is pure given a `RepoFS`; level is always gated — all lower-rung criteria must pass before a higher level is awarded; `ReportStore` is append-only JSONL; `rollup` `avgLevelFloor` is a floor-rounded mean.
- **Depends on:** none
- **Commands:** `bun test` · `bunx tsc --noEmit`
- **Before editing:** `MemoryRepoFS` is the contract of record — add criteria behind `Criterion` only; keep scoring pure and filesystem-abstracted so tests run without disk.
