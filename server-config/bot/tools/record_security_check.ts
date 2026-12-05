import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

type SecurityCheck = {
  status: "ok" | "needs_work" | "critical" | "unknown";
  summaryIt: string;
  nextStepIt: string | null;
  recordedAt: string;
};

type SecuritySnapshot = {
  checks: Record<string, SecurityCheck>;
  lastArea: string;
  recordedAt: string;
};

export default defineTool({
  description: prompt`
    Registra un controllo di sicurezza (firewall, aggiornamenti, SSH,
    accessi/permessi, intrusioni) con esito e spiegazione semplice.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    area: z.enum([
      "firewall",
      "updates",
      "ssh",
      "access_permissions",
      "intrusion_detection",
      "overall",
    ]),
    status: z.enum(["ok", "needs_work", "critical", "unknown"]),
    summaryIt: z.string().min(1).max(600),
    nextStepIt: z.string().min(1).max(400).optional(),
  }),
  async execute(input, ctx) {
    const recordedAt = new Date().toISOString();
    const key = `security:${ctx.session.id}`;
    const prev = (await ctx.host.kv.get(key)) as SecuritySnapshot | null;
    const checks: Record<string, SecurityCheck> = { ...(prev?.checks ?? {}) };
    const check: SecurityCheck = {
      status: input.status,
      summaryIt: input.summaryIt,
      nextStepIt: input.nextStepIt ?? null,
      recordedAt,
    };
    checks[input.area] = check;
    const snapshot: SecuritySnapshot = {
      checks,
      lastArea: input.area,
      recordedAt,
    };
    await ctx.host.kv.put(key, snapshot);
    return {
      ok: true as const,
      key,
      area: input.area,
      status: check.status,
      summaryIt: check.summaryIt,
      nextStepIt: check.nextStepIt,
      recordedAt: check.recordedAt,
    };
  },
});
