// Reports are append-only history: scan a repo, save the verdict, and the trend over time
// is the file. JSONL (one report per line) keeps it greppable and lets a scan append
// without rewriting prior runs - the same shape loop-closers' OutcomeStore uses. Sync fs,
// file-backed, no dependencies.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { ReadinessReport } from "./score";

export class ReportStore {
  constructor(private readonly path: string) {
    mkdirSync(dirname(path), { recursive: true });
    if (!existsSync(path)) {
      writeFileSync(path, "");
    }
  }

  /** Append a report and return it. */
  save(report: ReadinessReport): ReadinessReport {
    appendFileSync(this.path, JSON.stringify(report) + "\n");
    return report;
  }

  /** Every report ever saved, in insertion order. */
  list(): ReadinessReport[] {
    return readFileSync(this.path, "utf8")
      .split("\n")
      .filter((line) => line.trim() !== "")
      .map((line) => JSON.parse(line) as ReadinessReport);
  }
}
