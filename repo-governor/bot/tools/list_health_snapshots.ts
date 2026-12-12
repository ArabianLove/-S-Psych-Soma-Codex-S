import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { listHealthSnapshots } from "../lib/health-snapshots.js";

export default defineTool({
  description: prompt`
    Rule 9: list saved per-repo health snapshots for the human to read
    in chat. Free read.
  `,
  effect: "read",
  inputSchema: z.object({
    limit: z.number().int().min(1).max(100).optional(),
  }),
  async execute(input, ctx) {
    const snaps = await listHealthSnapshots(ctx.host.kv, input.limit ?? 30);
    return {
      ok: true as const,
      count: snaps.length,
      snapshots: snaps.map((s) => ({
        id: s.id,
        platform: s.platform,
        fullName: s.fullName,
        recordedAt: s.recordedAt,
        summary: s.summary,
        alerts: s.alerts,
      })),
    };
  },
});
