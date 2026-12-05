import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

export default defineTool({
  description: prompt`
    Chiudi un compito: stato finale, riassunto in italiano semplice,
    cosa verificare e follow-up. Una chiamata a fine lavoro.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    status: z.enum(["done", "blocked", "partial"]),
    summaryIt: z.string().min(1).max(800),
    verifyIt: z.array(z.string().min(1).max(240)).max(12).optional(),
    followUpsIt: z.array(z.string().min(1).max(240)).max(12).optional(),
  }),
  async execute(input, ctx) {
    const recordedAt = new Date().toISOString();
    const key = `outcome:${ctx.session.id}`;
    const outcome = {
      status: input.status,
      summaryIt: input.summaryIt,
      verifyIt: input.verifyIt ?? [],
      followUpsIt: input.followUpsIt ?? [],
      recordedAt,
    };
    await ctx.host.kv.put(key, outcome);
    return { ok: true as const, key, ...outcome };
  },
});
