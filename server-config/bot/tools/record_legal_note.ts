import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

type LegalNote = {
  topic:
    | "model_license"
    | "software_license"
    | "google_drive_privacy"
    | "ai_server_compliance"
    | "other";
  summaryIt: string;
  riskLevel: "low" | "medium" | "high";
  needsProfessional: boolean;
  professionalHintIt: string | null;
  recordedAt: string;
};

export default defineTool({
  description: prompt`
    Registra una nota di tutela legale semplificata (licenze modelli/software,
    privacy Google Drive, adempimenti base AI). Segnala se serve un professionista.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    topic: z.enum([
      "model_license",
      "software_license",
      "google_drive_privacy",
      "ai_server_compliance",
      "other",
    ]),
    summaryIt: z.string().min(1).max(800),
    riskLevel: z.enum(["low", "medium", "high"]),
    needsProfessional: z.boolean().default(false),
    professionalHintIt: z.string().min(1).max(400).optional(),
  }),
  async execute(input, ctx) {
    const recordedAt = new Date().toISOString();
    const key = `legal:${ctx.session.id}`;
    const prev = (await ctx.host.kv.get(key)) as { notes?: LegalNote[] } | null;
    const note: LegalNote = {
      topic: input.topic,
      summaryIt: input.summaryIt,
      riskLevel: input.riskLevel,
      needsProfessional: input.needsProfessional,
      professionalHintIt: input.professionalHintIt ?? null,
      recordedAt,
    };
    const notes = [...(prev?.notes ?? []), note].slice(-40);
    await ctx.host.kv.put(key, { notes, last: note, recordedAt });
    return { ok: true as const, key, ...note };
  },
});
