// repo-readiness: score a code repository's agent-readiness maturity (L1 Functional ->
// L5 Autonomous) by scanning its files. Pillar criteria on a gated ladder, per-app rollup,
// and a JSONL report store. Filesystem-abstracted so it runs against in-memory fixtures or
// a real checkout.

export { MemoryRepoFS, NodeRepoFS, walk, type RepoFS } from "./fs";
export { detectLanguages, discoverApps, type App } from "./detect";
export { CRITERIA, LEVELS, type Criterion, type Level } from "./criteria";
export { scoreRepo, type ReadinessReport } from "./score";
export { rollup } from "./rollup";
export { ReportStore } from "./store";
