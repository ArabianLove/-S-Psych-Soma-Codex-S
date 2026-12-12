import type { Octokit } from "@octokit/rest";
import { GITHUB_ACCOUNT_OWNER } from "./github-account.js";
import type { MutationKind, MutationPayload } from "./approval-registry.js";

export async function runRepoMutation(
  octokit: Octokit,
  kind: MutationKind,
  payload: MutationPayload,
): Promise<{ ok: true; detail: Record<string, unknown> } | { ok: false; error: string }> {
  if (payload.owner.toLowerCase() !== GITHUB_ACCOUNT_OWNER.toLowerCase()) {
    return {
      ok: false,
      error: `Only ${GITHUB_ACCOUNT_OWNER} repositories may be mutated (got ${payload.owner}).`,
    };
  }

  const { owner, repo } = payload;

  try {
    switch (kind) {
      case "open_pull_request": {
        if (!payload.title || !payload.head || !payload.base) {
          return { ok: false, error: "open_pull_request needs title, head, and base." };
        }
        const { data } = await octokit.rest.pulls.create({
          owner,
          repo,
          title: payload.title,
          head: payload.head,
          base: payload.base,
          body: payload.body,
        });
        return {
          ok: true,
          detail: { number: data.number, url: data.html_url, state: data.state },
        };
      }
      case "close_pull_request": {
        if (payload.number === undefined) {
          return { ok: false, error: "close_pull_request needs number." };
        }
        const { data } = await octokit.rest.pulls.update({
          owner,
          repo,
          pull_number: payload.number,
          state: "closed",
        });
        return {
          ok: true,
          detail: { number: data.number, url: data.html_url, state: data.state },
        };
      }
      case "merge_pull_request": {
        if (payload.number === undefined) {
          return { ok: false, error: "merge_pull_request needs number." };
        }
        const { data } = await octokit.rest.pulls.merge({
          owner,
          repo,
          pull_number: payload.number,
        });
        return {
          ok: true,
          detail: { merged: data.merged, sha: data.sha, message: data.message },
        };
      }
      case "create_issue": {
        if (!payload.title) {
          return { ok: false, error: "create_issue needs title." };
        }
        const { data } = await octokit.rest.issues.create({
          owner,
          repo,
          title: payload.title,
          body: payload.body,
        });
        return {
          ok: true,
          detail: { number: data.number, url: data.html_url, state: data.state },
        };
      }
      case "close_issue": {
        if (payload.number === undefined) {
          return { ok: false, error: "close_issue needs number." };
        }
        const { data } = await octokit.rest.issues.update({
          owner,
          repo,
          issue_number: payload.number,
          state: "closed",
        });
        return {
          ok: true,
          detail: { number: data.number, url: data.html_url, state: data.state },
        };
      }
      case "update_issue": {
        if (payload.number === undefined) {
          return { ok: false, error: "update_issue needs number." };
        }
        const { data } = await octokit.rest.issues.update({
          owner,
          repo,
          issue_number: payload.number,
          title: payload.title,
          body: payload.body,
        });
        return {
          ok: true,
          detail: { number: data.number, url: data.html_url, state: data.state },
        };
      }
      case "delete_branch": {
        if (!payload.branch) {
          return { ok: false, error: "delete_branch needs branch." };
        }
        await octokit.rest.git.deleteRef({
          owner,
          repo,
          ref: `heads/${payload.branch}`,
        });
        return { ok: true, detail: { deletedBranch: payload.branch } };
      }
      case "change_collaborator_permission": {
        if (!payload.username) {
          return { ok: false, error: "change_collaborator_permission needs username." };
        }
        if (payload.remove) {
          await octokit.rest.repos.removeCollaborator({
            owner,
            repo,
            username: payload.username,
          });
          return {
            ok: true,
            detail: { username: payload.username, removed: true },
          };
        }
        if (!payload.permission) {
          return {
            ok: false,
            error: "change_collaborator_permission needs permission unless remove=true.",
          };
        }
        await octokit.rest.repos.addCollaborator({
          owner,
          repo,
          username: payload.username,
          permission: payload.permission,
        });
        return {
          ok: true,
          detail: {
            username: payload.username,
            permission: payload.permission,
            removed: false,
          },
        };
      }
      case "set_branch_protection": {
        const branches =
          payload.branches && payload.branches.length > 0
            ? payload.branches
            : ["main", "master"];
        const requirePr = payload.requirePullRequest !== false;
        const blockForce = payload.blockForcePushes !== false;
        const applied: Array<Record<string, unknown>> = [];
        for (const branch of branches) {
          try {
            await octokit.rest.repos.updateBranchProtection({
              owner,
              repo,
              branch,
              required_status_checks: null,
              enforce_admins: true,
              required_pull_request_reviews: requirePr
                ? {
                    dismiss_stale_reviews: true,
                    require_code_owner_reviews: false,
                    required_approving_review_count: 1,
                  }
                : null,
              restrictions: null,
              allow_force_pushes: !blockForce,
              allow_deletions: false,
            });
            applied.push({
              branch,
              requirePullRequest: requirePr,
              blockForcePushes: blockForce,
              ok: true,
            });
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            applied.push({ branch, ok: false, error: message });
          }
        }
        const anyOk = applied.some((a) => a.ok === true);
        if (!anyOk) {
          return {
            ok: false,
            error: `Branch protection failed for all of: ${branches.join(", ")}. ${JSON.stringify(applied)}`,
          };
        }
        return {
          ok: true,
          detail: { platform: "github", branches: applied },
        };
      }
      case "sync_branch_with_base": {
        const head = payload.head?.trim();
        const base = payload.base?.trim() || "main";
        if (!head) {
          return {
            ok: false,
            error: "sync_branch_with_base needs payload.head (feature branch) and payload.base (default main).",
          };
        }
        if (payload.syncStrategy === "record_only") {
          return {
            ok: true,
            detail: {
              platform: "github",
              recorded: true,
              head,
              base,
              note: "Sync recorded only — no merge performed.",
            },
          };
        }
        // Merge base INTO head so the feature branch catches up.
        const { data } = await octokit.rest.repos.merge({
          owner,
          repo,
          base: head,
          head: base,
          commit_message:
            payload.body || `Sync ${head} with ${base} (repo-governor Rule 7)`,
        });
        return {
          ok: true,
          detail: {
            platform: "github",
            synced: true,
            head,
            base,
            sha: data.sha ?? null,
            htmlUrl: (data as { html_url?: string }).html_url ?? null,
          },
        };
      }
      case "set_tag_protection": {
        const patterns =
          payload.tagPatterns && payload.tagPatterns.length > 0
            ? payload.tagPatterns
            : ["v*", "release-*"];
        const applied: Array<Record<string, unknown>> = [];
        for (const pattern of patterns) {
          try {
            // REST: POST /repos/{owner}/{repo}/tags/protection
            const { data } = await octokit.request(
              "POST /repos/{owner}/{repo}/tags/protection",
              { owner, repo, pattern },
            );
            applied.push({
              pattern,
              ok: true,
              id: (data as { id?: number }).id ?? null,
            });
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            applied.push({ pattern, ok: false, error: message });
          }
        }
        const anyOk = applied.some((a) => a.ok === true);
        if (!anyOk) {
          return {
            ok: false,
            error: `Tag protection failed for all patterns: ${patterns.join(", ")}`,
          };
        }
        return {
          ok: true,
          detail: {
            platform: "github",
            tagPatterns: applied,
            note: "Release tags matching patterns cannot be rewritten/deleted by users without admin override.",
          },
        };
      }
      case "local_git_merge":
      case "local_git_push":
        return {
          ok: false,
          error: `Use platform=git for ${kind} (local working copy).`,
        };
      default: {
        const _exhaustive: never = kind;
        return { ok: false, error: `Unknown mutation kind: ${String(_exhaustive)}` };
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message };
  }
}
