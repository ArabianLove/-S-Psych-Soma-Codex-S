import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { GITHUB_ACCOUNT_OWNER } from "../lib/github-account.js";
import { markPrReadyForReview } from "../lib/review-pipeline.js";

export default defineTool({
  description: prompt`
    Flag that a coding agent marked a PR ready for review. Sets
    prReadyForReview=true and starts the triple-AI pipeline
    (Codex → Grok → Claude, or Composer instead of Claude if Claude
    wrote the code). Does NOT merge and does NOT write code. After
    this, delegate to the three rostered subagents, then
    record_ai_review for each. Human merge is blocked until all three
    approve.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    fullName: z
      .string()
      .min(3)
      .max(200)
      .describe(`owner/name, e.g. ${GITHUB_ACCOUNT_OWNER}/my-repo`),
    prNumber: z.number().int().positive(),
    headSha: z.string().max(64).optional(),
    codingAgent: z
      .string()
      .max(120)
      .optional()
      .describe("Who wrote the code, e.g. CurCode, Grok Build, Claude."),
    note: z.string().max(1000).optional(),
  }),
  async execute(input, ctx) {
    const [owner] = input.fullName.split("/");
    if ((owner ?? "").toLowerCase() !== GITHUB_ACCOUNT_OWNER.toLowerCase()) {
      return {
        ok: false as const,
        error: `Only ${GITHUB_ACCOUNT_OWNER} repos are in scope.`,
      };
    }
    try {
      const record = await markPrReadyForReview(ctx.host.kv, {
        fullName: input.fullName,
        prNumber: input.prNumber,
        headSha: input.headSha,
        codingAgent: input.codingAgent,
        note: input.note,
      });
      return {
        ok: true as const,
        prReadyForReview: true as const,
        phase: record.phase,
        pipelineId: record.id,
        fullName: record.fullName,
        prNumber: record.prNumber,
        claudeSubstituted: record.claudeSubstituted,
        reviewers: record.reviewers.map((r) => ({
          id: r.id,
          label: r.label,
          engine: r.engine,
          modelId: r.modelId,
          focus: r.focus,
        })),
        nextStep: record.claudeSubstituted
          ? "Delegate to reviewer-codex, reviewer-grok, reviewer-composer (Claude coded this PR). Then record_ai_review each."
          : "Delegate to reviewer-codex, reviewer-grok, reviewer-claude. Then record_ai_review each.",
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false as const, error: message };
    }
  },
});
