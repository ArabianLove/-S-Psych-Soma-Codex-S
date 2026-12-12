import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { getApproval, updateApproval } from "../lib/approval-registry.js";

export default defineTool({
  description: prompt`
    Cancel a proposed GitHub mutation that is still pending (human said no,
    or plan changed). Does not touch GitHub. Already executed records
    cannot be cancelled.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    approvalId: z.string().min(3).max(80),
    note: z.string().max(500).optional(),
  }),
  async execute(input, ctx) {
    const current = await getApproval(ctx.host.kv, input.approvalId);
    if (!current) {
      return { ok: false as const, error: `Unknown approvalId ${input.approvalId}` };
    }
    if (current.status === "executed") {
      return {
        ok: false as const,
        error: "Already executed on GitHub; cannot cancel.",
      };
    }
    if (current.status === "cancelled") {
      return { ok: true as const, approvalId: current.id, status: "cancelled" as const };
    }
    const updated = await updateApproval(ctx.host.kv, input.approvalId, {
      status: "cancelled",
      note: input.note ?? "Cancelled before human execution approval.",
    });
    return {
      ok: true as const,
      approvalId: updated?.id ?? input.approvalId,
      status: "cancelled" as const,
    };
  },
});
