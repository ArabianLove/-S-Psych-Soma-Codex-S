import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { listApprovals } from "../lib/approval-registry.js";

export default defineTool({
  description: prompt`
    List governance mutations waiting for (or already decided by) a human.
    Read-only. Use to show what still needs Approve / Deny.
  `,
  effect: "read",
  inputSchema: z.object({
    status: z
      .enum(["pending", "approved", "denied", "cancelled", "executed"])
      .optional(),
    limit: z.number().int().min(1).max(200).optional(),
  }),
  async execute(input, ctx) {
    const records = await listApprovals(ctx.host.kv, {
      status: input.status,
      limit: input.limit,
    });
    return {
      ok: true as const,
      count: records.length,
      approvals: records.map((r) => ({
        id: r.id,
        status: r.status,
        kind: r.kind,
        fullName: r.fullName,
        reason: r.reason,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        approvedBy: r.approvedBy ?? null,
        note: r.note ?? null,
      })),
    };
  },
});
