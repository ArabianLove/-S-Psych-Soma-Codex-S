import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

export default defineTool({
  description: prompt`
    Registra esito di un backup locale e/o su Google Drive, in forma
    comprensibile per un utente non tecnico.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    target: z.enum(["local", "google_drive", "both"]),
    status: z.enum(["ok", "partial", "failed", "scheduled"]),
    summaryIt: z.string().min(1).max(600),
    nextRunHintIt: z.string().min(1).max(240).optional(),
  }),
  async execute(input, ctx) {
    const recordedAt = new Date().toISOString();
    const key = `backup:${ctx.session.id}`;
    const entry = {
      target: input.target,
      status: input.status,
      summaryIt: input.summaryIt,
      nextRunHintIt: input.nextRunHintIt ?? null,
      recordedAt,
    };
    await ctx.host.kv.put(key, entry);
    return { ok: true as const, key, ...entry };
  },
});
