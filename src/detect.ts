// Languages and apps are inferred from manifest files, not from counting source
// extensions - a manifest is a deliberate declaration ("this is a Node package", "this is
// a Cargo crate") and is what an agent keys off when deciding how to build, test, and lint.
// An "app" is a directory that owns a manifest; a repo with one root manifest is a single
// app, a repo with manifests under several subdirs is a monorepo.

import type { RepoFS } from "./fs";
import { walk } from "./fs";

/** Manifest filename -> language it declares. A package.json maps to both js and ts
 *  because either can live under it; detectLanguages dedupes. */
const MANIFEST_LANGUAGES: Array<[file: string, languages: string[]]> = [
  ["package.json", ["javascript", "typescript"]],
  ["pyproject.toml", ["python"]],
  ["requirements.txt", ["python"]],
  ["Cargo.toml", ["rust"]],
  ["go.mod", ["go"]],
  ["pom.xml", ["java"]],
  ["build.gradle", ["java"]],
  ["Gemfile", ["ruby"]],
];

/** Any manifest filename that marks a directory as an app root. */
const MANIFEST_FILES: string[] = MANIFEST_LANGUAGES.map(([file]) => file);

function basename(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash === -1 ? path : path.slice(slash + 1);
}

function dirname(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash === -1 ? "" : path.slice(0, slash);
}

/** All distinct languages declared by manifests anywhere in the repo, sorted. */
export function detectLanguages(fs: RepoFS): string[] {
  const found = new Set<string>();
  for (const path of walk(fs)) {
    const name = basename(path);
    for (const [file, languages] of MANIFEST_LANGUAGES) {
      if (name === file) {
        for (const lang of languages) {
          found.add(lang);
        }
      }
    }
  }
  return [...found].sort();
}

export interface App {
  name: string;
  root: string;
}

/** Directories that own a manifest. A root manifest yields a single app named "root";
 *  manifests under subdirectories yield one app each (monorepo). If a repo has both a root
 *  manifest and sub-manifests, every manifest-owning directory is reported - the root and
 *  each package - so nothing that an agent would treat as a buildable unit is missed. */
export function discoverApps(fs: RepoFS): App[] {
  const roots = new Set<string>();
  for (const path of walk(fs)) {
    if (MANIFEST_FILES.includes(basename(path))) {
      roots.add(dirname(path));
    }
  }
  if (roots.size === 0) {
    return [];
  }
  return [...roots]
    .sort()
    .map((root) => ({ name: root === "" ? "root" : root, root }));
}
