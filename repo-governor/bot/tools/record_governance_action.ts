import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { appendGovernanceLog } from "../lib/governance-log.js";

export default defineTool({
  description: prompt`
    Persist a governance decision or oversight note (Rule 6 log).
    Call when the user decides something, after reviews, merges, branch
    protection changes, or refusals (e.g. secret blocked). Does not change
    hosts by itself — records intent for later turns and human audit.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    action: z
      .string()
      .min(1)
      .max(120)
      .describe("Short verb phrase, e.g. review-open-prs, merge-blocked-secret."),
    platform: z.enum(["github", "bitbucket", "git", "all"]).optional(),
    repos: z
      .array(z.string().min(3).max(200))
      .max(100)
      .optional()
      .describe("owner/name list; omit or empty means whole-account scope."),
    summary: z.string().min(1).max(2000),
    nextStep: z.string().max(500).optional(),
    relatedApprovalId: z.string().max(80).optional(),
  }),
  async execute(input, ctx) {
    const entry = await appendGovernanceLog(ctx.host.kv, {
      action: input.action,
      platform: input.platform ?? "all",
      repos: input.repos ?? [],
      summary: input.summary,
      nextStep: input.nextStep ?? null,
      sessionId: ctx.session.id,
      relatedApprovalId: input.relatedApprovalId ?? null,
    });
    return { ok: true as const, ...entry };
  },
});
