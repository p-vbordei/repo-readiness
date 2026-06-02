// A criterion is one yes/no question about a repo, scoped to an app root and tagged with
// the pillar it strengthens and the level it belongs to. The ladder runs L1 Functional ->
// L5 Autonomous: lower levels ask "can a human build and test this?", higher levels ask
// "can an *agent* find work, run it safely, and trust the result without a human in the
// loop?". Each check reads from the RepoFS and returns a one-line rationale either way, so
// a failing report tells you exactly what file to add.

import type { RepoFS } from "./fs";
import { walk } from "./fs";

export type Level = "L1" | "L2" | "L3" | "L4" | "L5";

export const LEVELS: Level[] = ["L1", "L2", "L3", "L4", "L5"];

export interface Criterion {
  id: string;
  pillar: string;
  level: Level;
  check(fs: RepoFS, appRoot: string): { pass: boolean; rationale: string };
}

/** Join an app root with a relative path, handling the root ("") case. */
function at(appRoot: string, path: string): string {
  return appRoot === "" ? path : `${appRoot}/${path}`;
}

/** True if any of the named files exists directly under the app root. */
function anyExists(fs: RepoFS, appRoot: string, names: string[]): boolean {
  return names.some((name) => fs.exists(at(appRoot, name)));
}

/** True if a JSON manifest under the app root declares the given top-level key path,
 *  e.g. ["scripts", "build"]. Best-effort: malformed JSON reads as absent. */
function packageJsonHas(fs: RepoFS, appRoot: string, keys: string[]): boolean {
  const raw = fs.read(at(appRoot, "package.json"));
  if (raw === null) {
    return false;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return false;
  }
  let cursor: unknown = parsed;
  for (const key of keys) {
    if (typeof cursor !== "object" || cursor === null || !(key in cursor)) {
      return false;
    }
    cursor = (cursor as Record<string, unknown>)[key];
  }
  return cursor !== undefined && cursor !== null && cursor !== "";
}

/** Files whose presence in a committed tree is a likely leaked secret. */
const SECRET_FILES: string[] = [".env", "id_rsa", "id_dsa", ".npmrc", "credentials.json", "secrets.yaml", "secrets.yml"];

/** Names that mark a directory as holding tests. */
const TEST_DIRS: string[] = ["test", "tests", "__tests__", "spec"];

function hasTestDir(fs: RepoFS, appRoot: string): boolean {
  if (anyExists(fs, appRoot, TEST_DIRS)) {
    return true;
  }
  // A *.test.* or *.spec.* file anywhere under the app root also counts.
  const prefix = appRoot === "" ? "" : `${appRoot}/`;
  return walk(fs).some((p) => {
    if (prefix !== "" && !p.startsWith(prefix)) {
      return false;
    }
    return /\.(test|spec)\.[a-z]+$/i.test(p);
  });
}

export const CRITERIA: Criterion[] = [
  // --- L1 Functional: a human can build and run it. ---
  {
    id: "build.manifest",
    pillar: "Build",
    level: "L1",
    check: (fs, root) => {
      const has = anyExists(fs, root, [
        "package.json",
        "pyproject.toml",
        "requirements.txt",
        "Cargo.toml",
        "go.mod",
        "pom.xml",
        "build.gradle",
        "Gemfile",
      ]);
      return { pass: has, rationale: has ? "a build manifest is present" : "no build manifest - the app's toolchain is undeclared" };
    },
  },
  {
    id: "docs.readme",
    pillar: "Docs",
    level: "L1",
    check: (fs, root) => {
      const has = anyExists(fs, root, ["README.md", "README.rst", "README.txt", "README"]);
      return { pass: has, rationale: has ? "a README is present" : "no README - nothing tells a newcomer how to start" };
    },
  },
  {
    id: "devenv.gitignore",
    pillar: "Security",
    level: "L1",
    check: (fs, root) => {
      // .gitignore is conventionally repo-root; accept it at root or app root.
      const has = fs.exists(".gitignore") || fs.exists(at(root, ".gitignore"));
      return { pass: has, rationale: has ? "a .gitignore is present" : "no .gitignore - build output and secrets risk being committed" };
    },
  },

  // --- L2 Reproducible: anyone gets the same build, and the build/test commands are explicit. ---
  {
    id: "build.script",
    pillar: "Build",
    level: "L2",
    check: (fs, root) => {
      const has =
        packageJsonHas(fs, root, ["scripts", "build"]) ||
        anyExists(fs, root, ["Makefile", "makefile", "Taskfile.yml", "justfile"]);
      return { pass: has, rationale: has ? "a build command is declared" : "no build script/target - the build step is tribal knowledge" };
    },
  },
  {
    id: "devenv.lockfile",
    pillar: "Dev-env",
    level: "L2",
    check: (fs, root) => {
      const has = anyExists(fs, root, [
        "package-lock.json",
        "bun.lockb",
        "bun.lock",
        "yarn.lock",
        "pnpm-lock.yaml",
        "poetry.lock",
        "Cargo.lock",
        "go.sum",
        "Gemfile.lock",
      ]);
      return { pass: has, rationale: has ? "a dependency lockfile pins versions" : "no lockfile - dependency versions drift between checkouts" };
    },
  },
  {
    id: "testing.suite",
    pillar: "Testing",
    level: "L2",
    check: (fs, root) => {
      const dir = hasTestDir(fs, root);
      const script = packageJsonHas(fs, root, ["scripts", "test"]);
      const has = dir || script;
      return { pass: has, rationale: has ? "a test suite or test command exists" : "no tests - changes can't be verified mechanically" };
    },
  },

  // --- L3 Guarded: style and quality are enforced, not just possible. ---
  {
    id: "style.linter",
    pillar: "Style/Validation",
    level: "L3",
    check: (fs, root) => {
      const has = anyExists(fs, root, [
        ".eslintrc",
        ".eslintrc.json",
        ".eslintrc.js",
        ".eslintrc.cjs",
        "eslint.config.js",
        "eslint.config.mjs",
        ".ruff.toml",
        "ruff.toml",
        ".flake8",
        ".rubocop.yml",
        "biome.json",
        ".golangci.yml",
        ".golangci.yaml",
      ]);
      return { pass: has, rationale: has ? "a linter config enforces style" : "no linter config - style is unenforced and reviews carry it" };
    },
  },
  {
    id: "testing.ci",
    pillar: "Task-discovery",
    level: "L3",
    check: (fs, root) => {
      // CI is conventionally repo-root.
      const has =
        fs.exists(".github/workflows") ||
        fs.exists(".gitlab-ci.yml") ||
        fs.exists(".circleci/config.yml") ||
        fs.exists("azure-pipelines.yml") ||
        fs.exists(at(root, ".github/workflows"));
      return { pass: has, rationale: has ? "CI config runs checks on every change" : "no CI - nothing gates merges automatically" };
    },
  },
  {
    id: "security.no-secrets",
    pillar: "Security",
    level: "L3",
    check: (fs) => {
      // Repo-wide: any obvious secret file committed anywhere fails this.
      const leaked = walk(fs).filter((p) => {
        const name = p.includes("/") ? p.slice(p.lastIndexOf("/") + 1) : p;
        return SECRET_FILES.includes(name);
      });
      const pass = leaked.length === 0;
      return {
        pass,
        rationale: pass ? "no obvious secret files are committed" : `secret-like file(s) committed: ${leaked.join(", ")}`,
      };
    },
  },

  // --- L4 Agent-legible: an agent can orient itself and find work without a human briefing. ---
  {
    id: "docs.agents",
    pillar: "Docs",
    level: "L4",
    check: (fs, root) => {
      const has = anyExists(fs, root, ["AGENTS.md", "CLAUDE.md", ".cursorrules"]) || fs.exists("AGENTS.md") || fs.exists("CLAUDE.md");
      return { pass: has, rationale: has ? "an agent guide (AGENTS.md/CLAUDE.md) is present" : "no agent guide - an agent has no map of conventions or commands" };
    },
  },
  {
    id: "taskdiscovery.issues",
    pillar: "Task-discovery",
    level: "L4",
    check: (fs) => {
      const has =
        fs.exists(".github/ISSUE_TEMPLATE") ||
        fs.exists(".github/ISSUE_TEMPLATE.md") ||
        fs.exists(".github/PULL_REQUEST_TEMPLATE.md") ||
        fs.exists("CONTRIBUTING.md");
      return { pass: has, rationale: has ? "issue/PR/contribution templates frame how work enters" : "no issue/PR templates - work has no structured entry point" };
    },
  },
  {
    id: "observability.config",
    pillar: "Observability",
    level: "L4",
    check: (fs, root) => {
      // Logging is hard to detect generically; we look for a config/env contract an
      // agent can read to learn how the app is configured and where it logs.
      const has = anyExists(fs, root, [
        ".env.example",
        ".env.sample",
        "config.example.json",
        "config.toml",
        "logging.conf",
        "logging.yaml",
      ]);
      return { pass: has, rationale: has ? "a config/env contract is documented" : "no config/env example - runtime configuration is undocumented" };
    },
  },

  // --- L5 Autonomous: the repo trusts machine verdicts enough to merge without a human. ---
  {
    id: "devenv.devcontainer",
    pillar: "Dev-env",
    level: "L5",
    check: (fs, root) => {
      const has =
        fs.exists(".devcontainer") ||
        fs.exists(".devcontainer.json") ||
        anyExists(fs, root, ["Dockerfile", "docker-compose.yml", "compose.yaml", "flake.nix", "shell.nix"]);
      return { pass: has, rationale: has ? "a reproducible dev environment (devcontainer/Docker/Nix) is defined" : "no devcontainer/Docker/Nix - an agent can't spin up a clean, identical workspace" };
    },
  },
  {
    id: "style.precommit",
    pillar: "Style/Validation",
    level: "L5",
    check: (fs, root) => {
      const has = anyExists(fs, root, [".pre-commit-config.yaml", ".pre-commit-config.yml", "lefthook.yml"]) || fs.exists(".husky");
      return { pass: has, rationale: has ? "pre-commit hooks enforce checks before code lands" : "no pre-commit hooks - checks run only later, if at all" };
    },
  },
  {
    id: "taskdiscovery.codeowners",
    pillar: "Task-discovery",
    level: "L5",
    check: (fs) => {
      const has = fs.exists("CODEOWNERS") || fs.exists(".github/CODEOWNERS") || fs.exists("docs/CODEOWNERS");
      return { pass: has, rationale: has ? "CODEOWNERS routes review automatically" : "no CODEOWNERS - review routing is manual" };
    },
  },
];
