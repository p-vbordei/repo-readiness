// A repo is just a tree of paths and contents. The scorer never touches a real disk -
// it asks three questions: does this path exist, what's in it, and what's under this
// directory. That keeps every criterion testable from an in-memory fixture, with a real
// node:fs adapter as an optional drop-in for scanning actual checkouts.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

export interface RepoFS {
  /** True if the path (file or directory) exists in the repo. */
  exists(path: string): boolean;
  /** File contents, or null if the path is missing or is a directory. */
  read(path: string): string | null;
  /** Immediate child names (files and directories) under `dir`, sorted. Empty if missing. */
  list(dir: string): string[];
}

/** Strip a leading "./" and any leading/trailing slashes so keys compare cleanly. */
function normalize(path: string): string {
  return path.replace(/^\.\//, "").replace(/^\/+/, "").replace(/\/+$/, "");
}

/** Backed by a `{ path: content }` map. Directories are implied by their children -
 *  no explicit directory entries are needed. */
export class MemoryRepoFS implements RepoFS {
  private readonly files: Map<string, string>;

  constructor(files: Record<string, string>) {
    this.files = new Map(Object.entries(files).map(([k, v]) => [normalize(k), v]));
  }

  exists(path: string): boolean {
    const p = normalize(path);
    if (p === "") {
      return true; // the repo root
    }
    if (this.files.has(p)) {
      return true;
    }
    const prefix = p + "/";
    for (const key of this.files.keys()) {
      if (key.startsWith(prefix)) {
        return true; // p is a directory containing at least one file
      }
    }
    return false;
  }

  read(path: string): string | null {
    const p = normalize(path);
    return this.files.has(p) ? (this.files.get(p) as string) : null;
  }

  list(dir: string): string[] {
    const d = normalize(dir);
    const prefix = d === "" ? "" : d + "/";
    const children = new Set<string>();
    for (const key of this.files.keys()) {
      if (prefix !== "" && !key.startsWith(prefix)) {
        continue;
      }
      const rest = key.slice(prefix.length);
      if (rest === "") {
        continue;
      }
      const slash = rest.indexOf("/");
      children.add(slash === -1 ? rest : rest.slice(0, slash));
    }
    return [...children].sort();
  }
}

/** Optional adapter over a real checkout. Reads are lazy and confined to `root`. */
export class NodeRepoFS implements RepoFS {
  constructor(private readonly root: string) {}

  private resolve(path: string): string {
    return join(this.root, normalize(path));
  }

  exists(path: string): boolean {
    return existsSync(this.resolve(path));
  }

  read(path: string): string | null {
    const full = this.resolve(path);
    if (!existsSync(full) || statSync(full).isDirectory()) {
      return null;
    }
    return readFileSync(full, "utf8");
  }

  list(dir: string): string[] {
    const full = this.resolve(dir);
    if (!existsSync(full) || !statSync(full).isDirectory()) {
      return [];
    }
    return readdirSync(full).sort();
  }
}

/** Every file path in the repo (relative to root), sorted. Used by repo-wide scans -
 *  e.g. secret detection - that can't target a single known path. A node is a directory
 *  iff it has children; anything else with content is a file. */
export function walk(fs: RepoFS, dir = ""): string[] {
  const out: string[] = [];
  for (const name of fs.list(dir)) {
    const child = dir === "" ? name : `${dir}/${name}`;
    const sub = fs.list(child);
    if (sub.length === 0) {
      out.push(child);
    } else {
      out.push(...walk(fs, child));
    }
  }
  return out;
}
