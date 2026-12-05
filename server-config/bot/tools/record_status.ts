import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

type PhaseStatus = {
  status: "not_started" | "in_progress" | "done" | "blocked" | "attention";
  summaryIt: string;
  nextHumanActionIt: string | null;
  recordedAt: string;
};

type StatusSnapshot = {
  phases: Record<string, PhaseStatus>;
  lastPhase: string;
  lastStatus: PhaseStatus["status"];
  summaryIt: string;
  nextHumanActionIt: string | null;
  recordedAt: string;
};

export default defineTool({
  description: prompt`
    Aggiorna lo stato della configurazione del server in linguaggio semplice.
    Usa dopo ogni passo rilevante (OS, GPU, LLM, Drive, sicurezza, backup).
  `,
  effect: "idempotent",
  inputSchema: z.object({
    phase: z.enum([
      "scelta",
      "provisioning",
      "os",
      "gpu_driver",
      "llm_stack",
      "graphics",
      "google_drive",
      "security",
      "monitoring",
      "backup",
      "legal",
      "ready",
      "maintenance",
    ]),
    status: z.enum(["not_started", "in_progress", "done", "blocked", "attention"]),
    summaryIt: z.string().min(1).max(800),
    nextHumanActionIt: z.string().min(1).max(400).optional(),
  }),
  async execute(input, ctx) {
    const recordedAt = new Date().toISOString();
    const key = `status:${ctx.session.id}`;
    const prev = (await ctx.host.kv.get(key)) as StatusSnapshot | null;
    const phases: Record<string, PhaseStatus> = { ...(prev?.phases ?? {}) };
    phases[input.phase] = {
      status: input.status,
      summaryIt: input.summaryIt,
      nextHumanActionIt: input.nextHumanActionIt ?? null,
      recordedAt,
    };
    const snapshot: StatusSnapshot = {
      phases,
      lastPhase: input.phase,
      lastStatus: input.status,
      summaryIt: input.summaryIt,
      nextHumanActionIt: input.nextHumanActionIt ?? null,
      recordedAt,
    };
    await ctx.host.kv.put(key, snapshot);
    return { ok: true as const, key, ...snapshot };
  },
});
