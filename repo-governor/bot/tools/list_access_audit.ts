import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { listAccessAudit } from "../lib/security-controls.js";

export default defineTool({
  description: prompt`
    Rule 14: list the access-attempt audit log (success and failure) for
    the human. Free read. Never includes passwords or tokens.
  `,
  effect: "read",
  inputSchema: z.object({
    limit: z.number().int().min(1).max(200).optional(),
  }),
  async execute(input, ctx) {
    const attempts = await listAccessAudit(ctx.host.kv, input.limit ?? 50);
    return {
      ok: true as const,
      count: attempts.length,
      suspiciousCount: attempts.filter((a) => a.suspicious).length,
      attempts,
    };
  },
});
