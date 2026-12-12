import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  getPipeline,
  listPipelines,
  missingReviewers,
} from "../lib/review-pipeline.js";

export default defineTool({
  description: prompt`
    Read the review pipeline status for one PR, or list recent pipelines.
    Shows prReadyForReview, phase, user reviewPolicy, selected roster
    (default Grok/Claude/Codex, or user-chosen 0–5 including optional
    Rabbit Code / Codacy), and missing approvals.
  `,
  effect: "read",
  inputSchema: z.object({
    fullName: z.string().min(3).max(200).optional(),
    prNumber: z.number().int().positive().optional(),
    limit: z.number().int().min(1).max(100).optional(),
  }),
  async execute(input, ctx) {
    if (input.fullName && input.prNumber !== undefined) {
      const record = await getPipeline(
        ctx.host.kv,
        input.fullName,
        input.prNumber,
      );
      if (!record) {
        return {
          ok: false as const,
          error: `No pipeline for ${input.fullName}#${input.prNumber}`,
        };
      }
      return {
        ok: true as const,
        pipeline: {
          id: record.id,
          fullName: record.fullName,
          prNumber: record.prNumber,
          phase: record.phase,
          prReadyForReview: record.prReadyForReview,
          readyNotifiedAt: record.readyNotifiedAt,
          codingAgent: record.codingAgent,
          reviewPolicy: record.reviewPolicy,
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
        fullName: p.fullName,
        prNumber: p.prNumber,
        phase: p.phase,
        prReadyForReview: p.prReadyForReview,
        reviewPolicy: p.reviewPolicy,
        selectedChoices: p.selectedChoices,
        missingReviewers: missingReviewers(p),
      })),
    };
  },
});
