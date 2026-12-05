import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

export default defineTool({
  description: prompt`
    Registra un intervento di manutenzione continua (aggiornamenti, pulizia,
    riavvii controllati, controlli servizi LLM/grafica) con esito semplice.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    kind: z.enum([
      "updates",
      "service_check",
      "cleanup",
      "restart",
      "driver",
      "other",
    ]),
    status: z.enum(["ok", "partial", "failed"]),
    summaryIt: z.string().min(1).max(600),
    nextCheckIt: z.string().min(1).max(240).optional(),
  }),
  async execute(input, ctx) {
    const recordedAt = new Date().toISOString();
    const key = `maintenance:${ctx.session.id}`;
    const entry = {
      kind: input.kind,
      status: input.status,
      summaryIt: input.summaryIt,
      nextCheckIt: input.nextCheckIt ?? null,
      recordedAt,
    };
    await ctx.host.kv.put(key, entry);
    return { ok: true as const, key, ...entry };
  },
});
