import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { listGovernanceLog } from "../lib/governance-log.js";

export default defineTool({
  description: prompt`
    Read the saved governance action log (Rule 6) for the human.
    Returns recent entries: action, platform, repos, summary, time.
    Free read — no Approve needed.
  `,
  effect: "read",
  inputSchema: z.object({
    limit: z.number().int().min(1).max(200).optional(),
    sessionOnly: z
      .boolean()
      .optional()
      .describe("If true, only this session's entries."),
  }),
  async execute(input, ctx) {
    const entries = await listGovernanceLog(ctx.host.kv, {
      limit: input.limit ?? 50,
      sessionId: input.sessionOnly ? ctx.session.id : undefined,
    });
    return {
      ok: true as const,
      count: entries.length,
      entries: entries.map((e) => ({
        id: e.id,
        action: e.action,
        platform: e.platform,
        repos: e.repos,
        scope: e.scope,
        summary: e.summary,
        nextStep: e.nextStep,
        recordedAt: e.recordedAt,
        relatedApprovalId: e.relatedApprovalId ?? null,
      })),
    };
  },
});
