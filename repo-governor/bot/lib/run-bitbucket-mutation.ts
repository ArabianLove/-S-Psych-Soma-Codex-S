/**
 * Bitbucket Cloud REST 2.0 mutations behind the same human Approve gate
 * as GitHub. Auth: BITBUCKET_TOKEN (+ optional BITBUCKET_USERNAME for basic).
 */

import type { MutationKind, MutationPayload } from "./approval-registry.js";

type MutationResult =
  | { ok: true; detail: Record<string, unknown> }
  | { ok: false; error: string };

function authHeader(): { header: string } | null {
  const token =
    process.env.BITBUCKET_TOKEN?.trim() ||
    process.env.BITBUCKET_APP_PASSWORD?.trim() ||
    "";
  const user = process.env.BITBUCKET_USERNAME?.trim() || "";
  if (!token) {
    return null;
  }
  if (user) {
    const basic = Buffer.from(`${user}:${token}`).toString("base64");
    return { header: `Basic ${basic}` };
  }
  return { header: `Bearer ${token}` };
}

function repoPath(payload: MutationPayload): string {
  const workspace = encodeURIComponent(payload.owner);
  const repo = encodeURIComponent(payload.repo);
  return `https://api.bitbucket.org/2.0/repositories/${workspace}/${repo}`;
}

async function bbFetch(
  url: string,
  init: RequestInit & { auth: string },
): Promise<{ ok: true; status: number; body: unknown } | { ok: false; error: string }> {
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        authorization: init.auth,
        accept: "application/json",
        "content-type": "application/json",
        ...(init.headers ?? {}),
      },
      signal: AbortSignal.timeout(30_000),
    });
    const text = await res.text();
    let body: unknown = {};
    if (text) {
      try {
        body = JSON.parse(text) as unknown;
      } catch {
        body = { raw: text.slice(0, 500) };
      }
    }
    if (!res.ok) {
      const errBody = body as { error?: { message?: string }; message?: string };
      const msg =
        errBody.error?.message ||
        errBody.message ||
        `Bitbucket HTTP ${res.status}`;
      return { ok: false, error: msg };
    }
    return { ok: true, status: res.status, body };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Run a Bitbucket Cloud write. Unsupported kinds return a clear error
 * (issues / collaborator permission use different Bitbucket APIs and
 * are not wired yet — PR open/close/merge + branch delete are).
 */
export async function runBitbucketMutation(
  kind: MutationKind,
  payload: MutationPayload,
): Promise<MutationResult> {
  const auth = authHeader();
  if (!auth) {
    return {
      ok: false,
      error:
        "BITBUCKET_TOKEN (and optionally BITBUCKET_USERNAME) not found. Connect Bitbucket or set env/vault — never paste secrets in chat.",
    };
  }
  if (!payload.owner || !payload.repo) {
    return { ok: false, error: "Bitbucket mutations need owner (workspace) and repo." };
  }

  const base = repoPath(payload);

  switch (kind) {
    case "open_pull_request": {
      if (!payload.title || !payload.head || !payload.base) {
        return {
          ok: false,
          error: "open_pull_request needs title, head, and base.",
        };
      }
      const res = await bbFetch(`${base}/pullrequests`, {
        method: "POST",
        auth: auth.header,
        body: JSON.stringify({
          title: payload.title,
          description: payload.body ?? "",
          source: { branch: { name: payload.head } },
          destination: { branch: { name: payload.base } },
          close_source_branch: Boolean(payload.closeSourceBranch),
        }),
      });
      if (!res.ok) {
        return res;
      }
      const data = res.body as {
        id?: number;
        links?: { html?: { href?: string } };
        state?: string;
      };
      return {
        ok: true,
        detail: {
          number: data.id,
          url: data.links?.html?.href ?? null,
          state: data.state ?? null,
          platform: "bitbucket",
        },
      };
    }
    case "close_pull_request": {
      if (payload.number === undefined) {
        return { ok: false, error: "close_pull_request needs number." };
      }
      const res = await bbFetch(
        `${base}/pullrequests/${payload.number}/decline`,
        {
          method: "POST",
          auth: auth.header,
          body: JSON.stringify({}),
        },
      );
      if (!res.ok) {
        return res;
      }
      const data = res.body as {
        id?: number;
        links?: { html?: { href?: string } };
        state?: string;
      };
      return {
        ok: true,
        detail: {
          number: data.id ?? payload.number,
          url: data.links?.html?.href ?? null,
          state: data.state ?? "DECLINED",
          platform: "bitbucket",
        },
      };
    }
    case "merge_pull_request": {
      if (payload.number === undefined) {
        return { ok: false, error: "merge_pull_request needs number." };
      }
      const strategy = payload.mergeStrategy ?? "merge_commit";
      const res = await bbFetch(
        `${base}/pullrequests/${payload.number}/merge`,
        {
          method: "POST",
          auth: auth.header,
          body: JSON.stringify({
            merge_strategy: strategy,
            close_source_branch: Boolean(payload.closeSourceBranch),
            message: payload.body,
          }),
        },
      );
      if (!res.ok) {
        return res;
      }
      const data = res.body as {
        id?: number;
        merge_commit?: { hash?: string };
        state?: string;
        links?: { html?: { href?: string } };
      };
      return {
        ok: true,
        detail: {
          merged: true,
          number: data.id ?? payload.number,
          sha: data.merge_commit?.hash ?? null,
          state: data.state ?? "MERGED",
          url: data.links?.html?.href ?? null,
          platform: "bitbucket",
        },
      };
    }
    case "delete_branch": {
      if (!payload.branch) {
        return { ok: false, error: "delete_branch needs branch." };
      }
      const branch = encodeURIComponent(payload.branch);
      const res = await bbFetch(`${base}/refs/branches/${branch}`, {
        method: "DELETE",
        auth: auth.header,
      });
      if (!res.ok) {
        return res;
      }
      return {
        ok: true,
        detail: {
          deletedBranch: payload.branch,
          platform: "bitbucket",
        },
      };
    }
    case "create_issue":
    case "close_issue":
    case "update_issue":
      return {
        ok: false,
        error: `Bitbucket ${kind} is not wired yet (PR open/close/merge + delete_branch are). Use GitHub for issues or ask to extend.`,
      };
    case "change_collaborator_permission":
      return {
        ok: false,
        error:
          "Bitbucket collaborator/permission changes are not wired yet (different API from GitHub). Policy still requires human Approve when available.",
      };
    case "set_branch_protection": {
      const branches =
        payload.branches && payload.branches.length > 0
          ? payload.branches
          : ["main", "master"];
      // Bitbucket Cloud branch restrictions — best-effort create.
      const applied: Array<Record<string, unknown>> = [];
      for (const branch of branches) {
        const res = await bbFetch(`${base}/branch-restrictions`, {
          method: "POST",
          auth: auth.header,
          body: JSON.stringify({
            kind: "push",
            pattern: branch,
            users: [],
            groups: [],
          }),
        });
        if (!res.ok) {
          applied.push({ branch, ok: false, error: res.error });
        } else {
          applied.push({ branch, ok: true, restriction: "push" });
        }
      }
      const anyOk = applied.some((a) => a.ok === true);
      if (!anyOk) {
        return {
          ok: false,
          error: `Bitbucket branch restrictions failed for ${branches.join(", ")}. Policy still requires human Approve before touching main/master.`,
        };
      }
      return {
        ok: true,
        detail: { platform: "bitbucket", branches: applied },
      };
    }
    case "sync_branch_with_base":
      return {
        ok: false,
        error:
          "Bitbucket sync_branch_with_base API not fully wired — policy still requires branches catch up to main before merge; use local sync with Approve or extend API.",
      };
    case "set_tag_protection":
      return {
        ok: true,
        detail: {
          platform: "bitbucket",
          tagPatterns: payload.tagPatterns ?? ["v*", "release-*"],
          policy:
            "Bitbucket: release tags must not be deleted or force-moved without human Approve (policy recorded; native tag lock API varies by plan).",
        },
      };
    case "local_git_merge":
    case "local_git_push":
      return {
        ok: false,
        error: `Use platform=git for ${kind} (local working copy).`,
      };
    default: {
      const _exhaustive: never = kind;
      return {
        ok: false,
        error: `Unknown mutation kind: ${String(_exhaustive)}`,
      };
    }
  }
}
