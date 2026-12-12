import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { GITHUB_ACCOUNT_OWNER } from "../lib/github-account.js";
import { listPipelines, missingReviewers } from "../lib/review-pipeline.js";
import { listApprovals } from "../lib/approval-registry.js";
import {
  listAccessAudit,
  listTokenLedger,
  checkHostHardening,
} from "../lib/security-controls.js";

const STALE_PR_DAYS = 3;

/**
 * Rule 8 — proactive alert scan. Call without being asked when waking
 * or between tasks; report findings to the human.
 */
export default defineTool({
  description: prompt`
    Rule 8: scan for proactive human alerts — stale/stuck PRs, pending
    permission mutations, blocked pipelines, anomalies. Call this on
    wake and when supervising repos WITHOUT waiting for the user to ask.
    Then tell the human clearly what needs attention.
  `,
  effect: "read",
  inputSchema: z.object({
    platform: z.enum(["github", "bitbucket", "git", "all"]).optional(),
    fullName: z.string().min(3).max(200).optional(),
    stalePrDays: z.number().int().min(1).max(30).optional(),
  }),
  async execute(input, ctx) {
    const alerts: Array<{
      kind: string;
      severity: "info" | "warn" | "critical";
      platform: string;
      fullName?: string;
      message: string;
    }> = [];
    const staleDays = input.stalePrDays ?? STALE_PR_DAYS;
    const platform = input.platform ?? "all";

    // Pipeline / merge gate anomalies (any platform keys in KV)
    const pipelines = await listPipelines(ctx.host.kv, 40);
    for (const p of pipelines) {
      if (input.fullName && p.fullName !== input.fullName) {
        continue;
      }
      if (platform !== "all" && (p.platform ?? "github") !== platform) {
        continue;
      }
      if (p.phase === "ai_reviews_failed") {
        alerts.push({
          kind: "pipeline_blocked",
          severity: "warn",
          platform: p.platform ?? "github",
          fullName: p.fullName,
          message: `PR #${p.prNumber} AI reviews failed / request_changes. Missing: ${missingReviewers(p).join(",") || "n/a"}.`,
        });
      } else if (
        p.phase === "ai_reviews_in_progress" ||
        p.phase === "pr_ready_for_review"
      ) {
        const missing = missingReviewers(p);
        if (missing.length > 0) {
          alerts.push({
            kind: "stale_pr",
            severity: "info",
            platform: p.platform ?? "github",
            fullName: p.fullName,
            message: `PR #${p.prNumber} waiting on AI reviews: ${missing.join(", ")}.`,
          });
        }
      }
    }

    const pending = await listApprovals(ctx.host.kv, {
      status: "pending",
      limit: 30,
    });
    for (const a of pending) {
      if (a.kind === "change_collaborator_permission") {
        alerts.push({
          kind: "permission_change",
          severity: "warn",
          platform: a.platform ?? "github",
          fullName: a.fullName,
          message: `Pending collaborator permission change needs your Approve (${a.id}).`,
        });
      }
      if (a.kind === "merge_pull_request" || a.kind === "local_git_merge") {
        alerts.push({
          kind: "stale_pr",
          severity: "info",
          platform: a.platform ?? "github",
          fullName: a.fullName,
          message: `Merge queued and waiting for your Approve (${a.id}).`,
        });
      }
    }

    if (platform === "github" || platform === "all") {
      try {
        const octokit = await ctx.host.github.getOctokit();
        const repos = input.fullName
          ? [input.fullName]
          : (
              await octokit.paginate(octokit.rest.repos.listForAuthenticatedUser, {
                affiliation: "owner,collaborator,organization_member",
                per_page: 30,
                sort: "updated",
              })
            )
              .filter((r) =>
                r.owner.login.toLowerCase() ===
                GITHUB_ACCOUNT_OWNER.toLowerCase(),
              )
              .slice(0, 15)
              .map((r) => r.full_name);

        const cutoff = Date.now() - staleDays * 86_400_000;
        for (const full of repos) {
          const [owner, repo] = full.split("/");
          if (!owner || !repo) {
            continue;
          }
          const prs = await octokit.rest.pulls.list({
            owner,
            repo,
            state: "open",
            per_page: 20,
          });
          for (const pr of prs.data) {
            const updated = new Date(pr.updated_at).getTime();
            if (updated < cutoff) {
              alerts.push({
                kind: "stale_pr",
                severity: "warn",
                platform: "github",
                fullName: full,
                message: `PR #${pr.number} "${pr.title}" idle >${staleDays}d (updated ${pr.updated_at}).`,
              });
            }
          }
        }
      } catch (err) {
        alerts.push({
          kind: "anomaly",
          severity: "info",
          platform: "github",
          message: `Could not scan GitHub PRs: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    }

    // Rules 11–15 security surfaces
    try {
      const ledger = await listTokenLedger(ctx.host.kv);
      for (const t of ledger) {
        if (t.status === "expired" || t.status === "due") {
          alerts.push({
            kind: "anomaly",
            severity: t.status === "expired" ? "critical" : "warn",
            platform: t.platform,
            message: `Token ${t.label} on ${t.platform} is ${t.status} (expires ${t.expiresAt}). Run rotate_access_tokens.`,
          });
        }
      }
    } catch {
      // ignore ledger read errors
    }
    try {
      const attempts = await listAccessAudit(ctx.host.kv, 20);
      for (const a of attempts.filter((x) => x.suspicious).slice(0, 5)) {
        alerts.push({
          kind: "anomaly",
          severity: "critical",
          platform: a.platform === "governor" ? "github" : a.platform === "all" ? "github" : a.platform,
          message: `Suspicious access: ${a.principal} success=${a.success} (${a.reason}) at ${a.at}`,
        });
      }
    } catch {
      // ignore
    }
    try {
      const host = checkHostHardening();
      if (!host.ok) {
        alerts.push({
          kind: "anomaly",
          severity: "warn",
          platform: "git",
          message: `Host hardening: unexpected ports ${host.unexpectedPorts.join(",") || "n/a"}. ${host.notes[0] ?? ""}`,
        });
      }
    } catch {
      // ignore
    }

    const critical = alerts.filter((a) => a.severity === "critical").length;
    const warn = alerts.filter((a) => a.severity === "warn").length;
    return {
      ok: true as const,
      alertCount: alerts.length,
      critical,
      warn,
      alerts,
      proactive:
        alerts.length === 0
          ? "No alerts right now."
          : `Notify the human now: ${alerts.length} alert(s) (${warn} warn, ${critical} critical). Do not wait for them to ask.`,
    };
  },
});
