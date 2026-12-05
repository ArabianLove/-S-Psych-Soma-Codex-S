import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

type AccessItem = {
  actor: string;
  actionIt: string;
  purposeIt: string | null;
  outcome: "ok" | "denied" | "error" | "unknown";
  recordedAt: string;
};

export default defineTool({
  description: prompt`
    Registra un evento di accesso o utilizzo del server (chi, cosa, quando)
    in linguaggio semplice, senza password o dati sensibili.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    actor: z.string().min(1).max(120),
    actionIt: z.string().min(1).max(240),
    purposeIt: z.string().min(1).max(240).optional(),
    outcome: z.enum(["ok", "denied", "error", "unknown"]).default("ok"),
  }),
  async execute(input, ctx) {
    const recordedAt = new Date().toISOString();
    const key = `access:${ctx.session.id}`;
    const prev = (await ctx.host.kv.get(key)) as { items?: AccessItem[] } | null;
    const item: AccessItem = {
      actor: input.actor,
      actionIt: input.actionIt,
      purposeIt: input.purposeIt ?? null,
      outcome: input.outcome,
      recordedAt,
    };
    const items = [...(prev?.items ?? []), item].slice(-200);
    await ctx.host.kv.put(key, { items, last: item, recordedAt });
    return { ok: true as const, key, ...item };
  },
});
