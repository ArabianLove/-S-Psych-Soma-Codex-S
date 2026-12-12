/**
 * Local Git discovery — every git working copy under search roots.
 * Full perimeter on the "Git" platform (disk), no hardcoded exclude list.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, basename } from "node:path";
import { localGitSearchRoots } from "./platform-scope.js";

export type ListedLocalGitRepo = {
  platform: "git";
  path: string;
  name: string;
  remotes: Array<{ name: string; url: string }>;
  headBranch: string | null;
  isBare: boolean;
};

function readRemotes(gitDir: string): Array<{ name: string; url: string }> {
  const configPath = join(gitDir, "config");
  const text = (() => {
    try {
      return readFileSync(configPath, "utf8");
    } catch {
      return "";
    }
  })();
  const remotes: Array<{ name: string; url: string }> = [];
  let current: string | null = null;
  for (const line of text.split(/\r?\n/)) {
    const section = line.match(/^\[remote "(.+)"\]\s*$/);
    if (section) {
      current = section[1] ?? null;
      continue;
    }
    if (current && /^\s*url\s*=\s*(.+)\s*$/.test(line)) {
      const url = line.replace(/^\s*url\s*=\s*/, "").trim();
      remotes.push({ name: current, url });
      current = null;
    }
  }
  return remotes;
}

function readHeadBranch(gitDir: string): string | null {
  try {
    const head = readFileSync(join(gitDir, "HEAD"), "utf8").trim();
    const m = head.match(/^ref:\s*refs\/heads\/(.+)$/);
    return m?.[1] ?? null;
  } catch {
    return null;
  }
}

function walkForGit(
  root: string,
  depth: number,
  maxDepth: number,
  out: ListedLocalGitRepo[],
  seen: Set<string>,
): void {
  if (depth > maxDepth || out.length >= 2000) {
    return;
  }
  let entries: string[];
  try {
    entries = readdirSync(root);
  } catch {
    return;
  }
  const gitPath = join(root, ".git");
  if (existsSync(gitPath)) {
    const isBare = !existsSync(join(gitPath, "HEAD")) && existsSync(join(root, "HEAD"));
    const gitDir = isBare ? root : gitPath;
    if (!seen.has(root)) {
      seen.add(root);
      out.push({
        platform: "git",
        path: root,
        name: basename(root),
        remotes: readRemotes(isBare ? root : gitPath),
        headBranch: readHeadBranch(gitDir),
        isBare: Boolean(isBare && existsSync(join(root, "HEAD"))),
      });
    }
    // Do not descend into nested projects under a git root by default.
    return;
  }
  for (const name of entries) {
    if (name === "node_modules" || name === ".git" || name === "dist") {
      continue;
    }
    const full = join(root, name);
    try {
      if (!statSync(full).isDirectory()) {
        continue;
      }
    } catch {
      continue;
    }
    walkForGit(full, depth + 1, maxDepth, out, seen);
  }
}

export function listLocalGitRepos(options?: {
  query?: string;
  limit?: number;
  offset?: number;
  maxDepth?: number;
  roots?: string[];
}): {
  platform: "git";
  rootsSearched: string[];
  totalMatched: number;
  offset: number;
  limit: number;
  hasMore: boolean;
  nextOffset: number | null;
  repos: ListedLocalGitRepo[];
} {
  const limit = Math.min(Math.max(options?.limit ?? 200, 1), 2000);
  const offset = Math.max(options?.offset ?? 0, 0);
  const maxDepth = Math.min(Math.max(options?.maxDepth ?? 4, 1), 8);
  const query = (options?.query ?? "").trim().toLowerCase();
  const roots = (options?.roots?.length
    ? options.roots
    : localGitSearchRoots()
  ).filter((r) => existsSync(r));

  const found: ListedLocalGitRepo[] = [];
  const seen = new Set<string>();
  for (const root of roots) {
    walkForGit(root, 0, maxDepth, found, seen);
  }

  const matched = found.filter((r) => {
    if (!query) {
      return true;
    }
    return (
      r.path.toLowerCase().includes(query) ||
      r.name.toLowerCase().includes(query) ||
      r.remotes.some((rem) => rem.url.toLowerCase().includes(query))
    );
  });

  const totalMatched = matched.length;
  const repos = matched.slice(offset, offset + limit);
  const next = offset + repos.length;
  const hasMore = next < totalMatched;
  return {
    platform: "git",
    rootsSearched: roots,
    totalMatched,
    offset,
    limit,
    hasMore,
    nextOffset: hasMore ? next : null,
    repos,
  };
}
