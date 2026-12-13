/**
 * Local Git mutations behind the same human Approve gate as hosted PRs.
 * No silent merge or push — ever.
 */

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { MutationKind, MutationPayload } from "./approval-registry.js";

type MutationResult =
  | { ok: true; detail: Record<string, unknown> }
  | { ok: false; error: string };

function runGit(
  cwd: string,
  args: string[],
): { ok: true; stdout: string } | { ok: false; error: string } {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    timeout: 60_000,
  });
  if (result.error) {
    return { ok: false, error: result.error.message };
  }
  if (result.status !== 0) {
    const err = (result.stderr || result.stdout || `git exit ${result.status}`).trim();
    return { ok: false, error: err.slice(0, 2000) };
  }
  return { ok: true, stdout: (result.stdout ?? "").trim() };
}

export async function runLocalGitMutation(
  kind: MutationKind,
  payload: MutationPayload,
): Promise<MutationResult> {
  if (
    kind !== "local_git_merge" &&
    kind !== "local_git_push" &&
    kind !== "set_branch_protection" &&
    kind !== "sync_branch_with_base" &&
    kind !== "set_tag_protection"
  ) {
    return {
      ok: false,
      error: `Local Git runner does not handle ${kind}. Use platform github|bitbucket for hosted mutations.`,
    };
  }

  if (kind === "set_branch_protection") {
    const branches =
      payload.branches && payload.branches.length > 0
        ? payload.branches
        : ["main", "master"];
    return {
      ok: true,
      detail: {
        platform: "git",
        kind,
        localPath: payload.localPath ?? null,
        protectedBranches: branches,
        blockForcePushes: payload.blockForcePushes !== false,
        policy:
          "Local policy: never force-push or direct-merge these branches without human Approve. Set hosted protection on remotes too.",
      },
    };
  }

  if (kind === "set_tag_protection") {
    return {
      ok: true,
      detail: {
        platform: "git",
        kind,
        tagPatterns: payload.tagPatterns ?? ["v*", "release-*"],
        policy:
          "Local policy: do not delete or move release tags (v*, release-*) without human Approve.",
      },
    };
  }

  if (kind === "sync_branch_with_base") {
    const localPath = payload.localPath?.trim();
    if (!localPath) {
      return { ok: false, error: "sync_branch_with_base needs localPath." };
    }
    const cwd = resolve(localPath);
    if (!existsSync(cwd) || !existsSync(resolve(cwd, ".git"))) {
      return { ok: false, error: `Not a Git working copy: ${cwd}` };
    }
    const head = payload.head?.trim();
    const base = payload.base?.trim() || "main";
    if (!head) {
      return { ok: false, error: "sync_branch_with_base needs payload.head." };
    }
    const checkout = runGit(cwd, ["checkout", head]);
    if (!checkout.ok) {
      return checkout;
    }
    const merge = runGit(cwd, [
      "merge",
      "--no-ff",
      base,
      "-m",
      payload.body || `Sync ${head} with ${base} (repo-governor Rule 7)`,
    ]);
    if (!merge.ok) {
      return merge;
    }
    return {
      ok: true,
      detail: {
        platform: "git",
        synced: true,
        head,
        base,
        localPath: cwd,
        stdout: merge.stdout,
      },
    };
  }

  const localPath = payload.localPath?.trim();
  if (!localPath) {
    return {
      ok: false,
      error: "local_git_* mutations need payload.localPath (absolute working copy).",
    };
  }
  const cwd = resolve(localPath);
  if (!existsSync(cwd) || !existsSync(resolve(cwd, ".git"))) {
    return {
      ok: false,
      error: `Not a Git working copy: ${cwd}`,
    };
  }

  if (kind === "local_git_merge") {
    const head = payload.head?.trim();
    const base = payload.base?.trim();
    if (!head || !base) {
      return {
        ok: false,
        error: "local_git_merge needs payload.head (source) and payload.base (target).",
      };
    }
    const checkout = runGit(cwd, ["checkout", base]);
    if (!checkout.ok) {
      return checkout;
    }
    const merge = runGit(cwd, ["merge", "--no-ff", head, "-m", payload.body || `Merge ${head} into ${base}`]);
    if (!merge.ok) {
      return merge;
    }
    return {
      ok: true,
      detail: {
        platform: "git",
        kind,
        localPath: cwd,
        base,
        head,
        stdout: merge.stdout,
      },
    };
  }

  // local_git_push — never --force (Rule 10).
  const branch = payload.branch?.trim() || payload.head?.trim();
  const remote = payload.remote?.trim() || "origin";
  if (!branch) {
    return {
      ok: false,
      error: "local_git_push needs payload.branch (or head).",
    };
  }
  const push = runGit(cwd, ["push", remote, branch]);
  if (!push.ok) {
    return push;
  }
  return {
    ok: true,
    detail: {
      platform: "git",
      kind,
      localPath: cwd,
      remote,
      branch,
      stdout: push.stdout,
    },
  };
}
