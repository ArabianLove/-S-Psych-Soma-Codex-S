import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { recordAccessAttempt } from "../lib/security-controls.js";
import { appendGovernanceLog } from "../lib/governance-log.js";

export default defineTool({
  description: prompt`
    Rules 12+14: record a successful or failed access attempt. Applies
    brute-force lockout after repeated failures and returns an immediate
    alert string for suspicious activity — tell the human right away.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    platform: z.enum(["github", "bitbucket", "git", "governor", "all"]),
    principal: z
      .string()
      .min(1)
      .max(200)
      .describe("User/login/IP label being audited (never a password)."),
    success: z.boolean(),
    reason: z.string().min(1).max(500),
    source: z.string().max(200).optional(),
  }),
  async execute(input, ctx) {
    const result = await recordAccessAttempt(ctx.host.kv, {
      platform: input.platform,
      principal: input.principal,
      success: input.success,
      reason: input.reason,
      source: input.source,
    });
    if (result.alert) {
      await appendGovernanceLog(ctx.host.kv, {
        action: "security:access-alert",
        platform:
          input.platform === "governor" || input.platform === "all"
            ? "all"
            : input.platform,
        summary: result.alert,
        sessionId: ctx.session.id,
        nextStep: "Notify the human immediately (Rule 14).",
      });
    }
    return {
      ok: true as const,
      locked: result.locked,
      alert: result.alert,
      notifyHumanNow: Boolean(result.alert),
      attempt: {
        id: result.attempt.id,
        at: result.attempt.at,
        platform: result.attempt.platform,
        principal: result.attempt.principal,
        success: result.attempt.success,
        reason: result.attempt.reason,
        suspicious: result.attempt.suspicious,
      },
    };
  },
});
