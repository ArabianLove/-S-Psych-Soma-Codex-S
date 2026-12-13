import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { GITHUB_ACCOUNT_OWNER } from "../lib/github-account.js";

/**
 * Rule 7 — detect branches behind main/master (GitHub via compare).
 */
export default defineTool({
  description: prompt`
    Rule 7: check which branches are behind the base (main/master) so
    none stay stale. Free read. To sync, propose sync_branch_with_base
    and wait for human Approve — never rewrite silently.
  `,
  effect: "read",
  inputSchema: z.object({
    platform: z.enum(["github", "bitbucket", "git"]).optional(),
    fullName: z.string().min(3).max(200),
    base: z.string().max(200).optional().describe("Default: main, else master."),
    localPath: z.string().max(1000).optional(),
    limit: z.number().int().min(1).max(100).optional(),
  }),
  async execute(input, ctx) {
    const platform = input.platform ?? "github";
    const limit = input.limit ?? 30;

    if (platform === "github") {
      const [owner, repo] = input.fullName.split("/");
      if (!owner || !repo) {
        return { ok: false as const, error: "fullName must be owner/repo" };
      }
      if (owner.toLowerCase() !== GITHUB_ACCOUNT_OWNER.toLowerCase()) {
        return {
          ok: false as const,
          error: `Only ${GITHUB_ACCOUNT_OWNER} repos in scope for GitHub.`,
        };
      }
      try {
        const octokit = await ctx.host.github.getOctokit();
        const repoInfo = await octokit.rest.repos.get({ owner, repo });
        const base =
          input.base ||
          repoInfo.data.default_branch ||
          "main";
        const branches = await octokit.paginate(
          octokit.rest.repos.listBranches,
          { owner, repo, per_page: 100 },
        );
        const behind: Array<{
          branch: string;
          aheadBy: number;
          behindBy: number;
        }> = [];
        for (const b of branches) {
          if (b.name === base) {
            continue;
          }
          try {
            const cmp = await octokit.rest.repos.compareCommits({
              owner,
              repo,
              base,
              head: b.name,
            });
            if ((cmp.data.behind_by ?? 0) > 0) {
              behind.push({
                branch: b.name,
                aheadBy: cmp.data.ahead_by ?? 0,
                behindBy: cmp.data.behind_by ?? 0,
              });
            }
          } catch {
            // skip compare failures (e.g. unrelated histories)
          }
          if (behind.length >= limit) {
            break;
          }
        }
        behind.sort((a, b) => b.behindBy - a.behindBy);
        return {
          ok: true as const,
          platform,
          fullName: input.fullName,
          base,
          behindCount: behind.length,
          behind: behind.slice(0, limit),
          nextStep:
            behind.length === 0
              ? "All checked branches are up to date with base."
              : "Propose sync_branch_with_base for each stale branch (needs human Approve).",
        };
      } catch (err) {
        return {
          ok: false as const,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }

    if (platform === "git") {
      const { spawnSync } = await import("node:child_process");
      const cwd = input.localPath;
      if (!cwd) {
        return {
          ok: false as const,
          error: "platform=git needs localPath",
        };
      }
      const base = input.base || "main";
      const list = spawnSync(
        "git",
        ["for-each-ref", "--format=%(refname:short)", "refs/heads"],
        { cwd, encoding: "utf8" },
      );
      if (list.status !== 0) {
        return {
          ok: false as const,
          error: list.stderr || "git for-each-ref failed",
        };
      }
      const branches = list.stdout
        .split("\n")
        .map((s) => s.trim())
        .filter((b) => b && b !== base);
      const behind: Array<{ branch: string; behindBy: number }> = [];
      for (const branch of branches) {
        const rev = spawnSync(
          "git",
          ["rev-list", "--count", `${branch}..${base}`],
          { cwd, encoding: "utf8" },
        );
        const n = Number((rev.stdout || "0").trim());
        if (Number.isFinite(n) && n > 0) {
          behind.push({ branch, behindBy: n });
        }
        if (behind.length >= limit) {
          break;
        }
      }
      return {
        ok: true as const,
        platform,
        fullName: input.fullName,
        localPath: cwd,
        base,
        behindCount: behind.length,
        behind,
        nextStep:
          behind.length === 0
            ? "Local branches up to date."
            : "Propose sync_branch_with_base (platform=git) after Approve.",
      };
    }

    return {
      ok: true as const,
      platform,
      fullName: input.fullName,
      behindCount: 0,
      behind: [],
      note: "Bitbucket compare not fully wired — policy still requires sync before merge; use remote sync manually or extend API.",
      nextStep: "Track stale PRs via scan_governance_alerts meanwhile.",
    };
  },
});
