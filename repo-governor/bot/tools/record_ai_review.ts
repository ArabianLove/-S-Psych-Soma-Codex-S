import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { GITHUB_ACCOUNT_OWNER } from "../lib/github-account.js";
import {
  missingReviewers,
  recordAiReview,
  type ScmPlatform,
} from "../lib/review-pipeline.js";

export default defineTool({
  description: prompt`
    Record one AI reviewer verdict for the review pipeline on GitHub or
    Bitbucket. Call once per rostered reviewer after delegating. Valid
    ids depend on the user's policy (default three, or their exact/max
    selection, including optional rabbit/codacy when chosen). When every
    rostered reviewer approves — or the policy was none — phase is
    ready_for_human_merge. Pass the same platform used in mark_pr_ready.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    platform: z
      .enum(["github", "bitbucket"])
      .optional()
      .describe("Defaults to github. Must match mark_pr_ready."),
    fullName: z.string().min(3).max(200),
    prNumber: z.number().int().positive(),
    reviewerId: z.enum([
      "reviewer-codex",
      "reviewer-grok",
      "reviewer-claude",
      "reviewer-composer",
      "reviewer-rabbit",
      "reviewer-codacy",
    ]),
    verdict: z.enum(["approve", "request_changes", "comment"]),
    summary: z.string().min(1).max(2000),
    findings: z.array(z.string().max(500)).max(30).optional(),
  }),
  async execute(input, ctx) {
    const platform: ScmPlatform = input.platform ?? "github";
    const [owner] = input.fullName.split("/");
    if (
      platform === "github" &&
      (owner ?? "").toLowerCase() !== GITHUB_ACCOUNT_OWNER.toLowerCase()
    ) {
      return {
        ok: false as const,
        error: `Only ${GITHUB_ACCOUNT_OWNER} repos are in scope for GitHub.`,
      };
    }
    try {
      const record = await recordAiReview(ctx.host.kv, {
        platform,
        fullName: input.fullName,
        prNumber: input.prNumber,
        reviewerId: input.reviewerId,
        verdict: input.verdict,
        summary: input.summary,
        findings: input.findings,
      });
      return {
        ok: true as const,
        platform: record.platform,
        phase: record.phase,
        prReadyForReview: record.prReadyForReview,
        readyForHumanMerge: record.phase === "ready_for_human_merge",
        reviewPolicy: record.reviewPolicy,
        missingReviewers: missingReviewers(record),
        reviews: record.reviews.map((r) => ({
          reviewerId: r.reviewerId,
          modelId: r.modelId,
          verdict: r.verdict,
          summary: r.summary,
        })),
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false as const, error: message };
    }
  },
});
