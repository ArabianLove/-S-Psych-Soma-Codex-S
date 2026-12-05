import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

export default defineTool({
  description: prompt`
    Registra un piano breve prima di lavori non banali (deploy, sicurezza,
    backup, scelta Hetzner vs hardware). Una chiamata per compito.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    goal: z.string().min(1).max(500),
    steps: z.array(z.string().min(1).max(240)).min(1).max(12),
    risks: z.array(z.string().min(1).max(240)).max(8).optional(),
  }),
  async execute(input, ctx) {
    const recordedAt = new Date().toISOString();
    const key = `plan:${ctx.session.id}`;
    const plan = {
      goal: input.goal,
      steps: input.steps,
      risks: input.risks ?? [],
      recordedAt,
    };
    await ctx.host.kv.put(key, plan);
    return { ok: true as const, key, ...plan };
  },
});
