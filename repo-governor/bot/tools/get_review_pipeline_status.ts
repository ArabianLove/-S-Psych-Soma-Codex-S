import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  getPipeline,
  listPipelines,
  missingReviewers,
  REVIEW_FOCUS_PROMPT,
  type ScmPlatform,
} from "../lib/review-pipeline.js";

export default defineTool({
  description: prompt`
    Read the review pipeline status for one PR on GitHub or Bitbucket,
    or list recent pipelines. Shows platform, prReadyForReview, phase,
    user reviewPolicy, Rule 16 reviewFocus, selected roster (default
    Grok/Claude/Codex, or user-chosen 0–5 including optional Rabbit Code
    / Codacy), and missing approvals.
  `,
  effect: "read",
  inputSchema: z.object({
    platform: z
      .enum(["github", "bitbucket"])
      .optional()
      .describe("Defaults to github when looking up one PR."),
    fullName: z.string().min(3).max(200).optional(),
    prNumber: z.number().int().positive().optional(),
    limit: z.number().int().min(1).max(100).optional(),
  }),
  async execute(input, ctx) {
    if (input.fullName && input.prNumber !== undefined) {
      const platform: ScmPlatform = input.platform ?? "github";
      const record = await getPipeline(
        ctx.host.kv,
        input.fullName,
        input.prNumber,
        platform,
      );
      if (!record) {
        return {
          ok: false as const,
          error: `No pipeline for ${platform}:${input.fullName}#${input.prNumber}`,
        };
      }
      return {
        ok: true as const,
        pipeline: {
          id: record.id,
          platform: record.platform ?? platform,
          fullName: record.fullName,
          prNumber: record.prNumber,
          phase: record.phase,
          prReadyForReview: record.prReadyForReview,
          readyNotifiedAt: record.readyNotifiedAt,
          codingAgent: record.codingAgent,
          reviewPolicy: record.reviewPolicy,
          reviewFocus: record.reviewFocus,
          reviewFocusReminder: REVIEW_FOCUS_PROMPT[record.reviewFocus],
          selectedChoices: record.selectedChoices,
          reviewers: record.reviewers,
          reviews: record.reviews,
          missingReviewers: missingReviewers(record),
          readyForHumanMerge: record.phase === "ready_for_human_merge",
        },
      };
    }
    const pipelines = await listPipelines(ctx.host.kv, input.limit ?? 20);
    return {
      ok: true as const,
      count: pipelines.length,
      pipelines: pipelines.map((p) => ({
        id: p.id,
        platform: p.platform ?? "github",
        fullName: p.fullName,
        prNumber: p.prNumber,
        phase: p.phase,
        prReadyForReview: p.prReadyForReview,
        reviewPolicy: p.reviewPolicy,
        reviewFocus: p.reviewFocus,
        reviewFocusReminder: REVIEW_FOCUS_PROMPT[p.reviewFocus],
        selectedChoices: p.selectedChoices,
        missingReviewers: missingReviewers(p),
      })),
    };
  },
});
