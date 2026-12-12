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
