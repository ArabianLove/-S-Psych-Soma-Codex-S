import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

type AlertItem = {
  resource: "ram" | "vram" | "disk" | "temperature" | "other";
  level: "green" | "yellow" | "red";
  messageIt: string;
  suggestedActionIt: string | null;
  recordedAt: string;
};

export default defineTool({
  description: prompt`
    Registra un avviso risorse (RAM, VRAM, disco, temperatura) con
    semaforo Verde/Giallo/Rosso e messaggio semplice per l'utente.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    resource: z.enum(["ram", "vram", "disk", "temperature", "other"]),
    level: z.enum(["green", "yellow", "red"]),
    messageIt: z.string().min(1).max(500),
    suggestedActionIt: z.string().min(1).max(400).optional(),
  }),
  async execute(input, ctx) {
    const recordedAt = new Date().toISOString();
    const key = `alerts:${ctx.session.id}`;
    const prev = (await ctx.host.kv.get(key)) as { items?: AlertItem[] } | null;
    const item: AlertItem = {
      resource: input.resource,
      level: input.level,
      messageIt: input.messageIt,
      suggestedActionIt: input.suggestedActionIt ?? null,
      recordedAt,
    };
    const items = [...(prev?.items ?? []), item].slice(-50);
    await ctx.host.kv.put(key, { items, last: item, recordedAt });
    return { ok: true as const, key, ...item };
  },
});
