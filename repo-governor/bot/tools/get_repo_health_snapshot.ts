import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { GITHUB_ACCOUNT_OWNER, getRepoSnapshot } from "../lib/github-account.js";
import { saveHealthSnapshot } from "../lib/health-snapshots.js";
import { getPipeline, listPipelines } from "../lib/review-pipeline.js";

export default defineTool({
  description: prompt`
    Rule 9: build and save a readable health snapshot for one repo
    (open PRs, pipeline state, protection hints). Call periodically and
    when supervising; show the summary in chat to the human.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    platform: z.enum(["github", "bitbucket", "git"]).optional(),
    fullName: z.string().min(3).max(200),
    localPath: z.string().max(1000).optional(),
  }),
  async execute(input, ctx) {
    const platform = input.platform ?? "github";
    const alerts: string[] = [];
    let openPrCount = 0;
    let stalePrCount = 0;
    let defaultBranch: string | null = null;
    let branchesBehindBase = 0;
    let branchProtectionOk: boolean | null = null;
    let raw: Record<string, unknown> = {};

    if (platform === "github") {
      const [owner] = input.fullName.split("/");
      if ((owner ?? "").toLowerCase() !== GITHUB_ACCOUNT_OWNER.toLowerCase()) {
        return {
          ok: false as const,
          error: `Only ${GITHUB_ACCOUNT_OWNER} repos in scope.`,
        };
      }
      try {
        const octokit = await ctx.host.github.getOctokit();
        const snap = await getRepoSnapshot(octokit, input.fullName);
        if (!snap.ok) {
          return snap;
        }
        defaultBranch = snap.defaultBranch;
        openPrCount = snap.openPullRequests?.length ?? 0;
        for (const pr of snap.openPullRequests ?? []) {
          const pipeline = await getPipeline(
            ctx.host.kv,
            input.fullName,
            pr.number,
            "github",
          );
          if (
            pipeline &&
            (pipeline.phase === "ai_reviews_failed" ||
              pipeline.phase === "ai_reviews_in_progress")
          ) {
            stalePrCount += 1;
            alerts.push(`PR #${pr.number} phase=${pipeline.phase}`);
          }
        }
        // Protection probe on default branch
        if (defaultBranch) {
          try {
            await octokit.rest.repos.getBranchProtection({
              owner: owner!,
              repo: input.fullName.split("/")[1]!,
              branch: defaultBranch,
            });
            branchProtectionOk = true;
          } catch {
            branchProtectionOk = false;
            alerts.push(`No branch protection on ${defaultBranch}`);
          }
        }
        raw = { snapshot: snap };
      } catch (err) {
        return {
          ok: false as const,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    } else {
      const pipes = (await listPipelines(ctx.host.kv, 30)).filter(
        (p) =>
          p.fullName === input.fullName &&
          (p.platform ?? "github") === platform,
      );
      openPrCount = pipes.length;
      stalePrCount = pipes.filter(
        (p) =>
          p.phase === "ai_reviews_failed" ||
          p.phase === "ai_reviews_in_progress",
      ).length;
      if (stalePrCount > 0) {
        alerts.push(`${stalePrCount} pipeline(s) not ready for merge`);
      }
      raw = { localPath: input.localPath ?? null, pipelines: pipes.length };
    }

    const summary = [
      `${platform}:${input.fullName}`,
      `openPRs=${openPrCount}`,
      `staleish=${stalePrCount}`,
      `behindBranches=${branchesBehindBase}`,
      `protection=${branchProtectionOk === null ? "unknown" : branchProtectionOk ? "ok" : "missing"}`,
      alerts.length ? `alerts=${alerts.length}` : "alerts=0",
    ].join(" · ");

    const saved = await saveHealthSnapshot(ctx.host.kv, {
      platform,
      fullName: input.fullName,
      defaultBranch,
      openPrCount,
      stalePrCount,
      branchesBehindBase,
      branchProtectionOk,
      tagProtectionOk: null,
      alerts,
      summary,
      raw,
    });

    return {
      ok: true as const,
      readable: summary,
      tip: "Show this summary in chat. Re-run periodically (Rule 9).",
      snapshot: {
        id: saved.id,
        platform: saved.platform,
        fullName: saved.fullName,
        recordedAt: saved.recordedAt,
        defaultBranch: saved.defaultBranch,
        openPrCount: saved.openPrCount,
        stalePrCount: saved.stalePrCount,
        branchesBehindBase: saved.branchesBehindBase,
        branchProtectionOk: saved.branchProtectionOk,
        tagProtectionOk: saved.tagProtectionOk,
        alerts: saved.alerts,
        summary: saved.summary,
      },
    };
  },
});
