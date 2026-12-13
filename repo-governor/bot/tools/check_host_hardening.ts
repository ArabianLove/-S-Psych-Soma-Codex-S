import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { checkHostHardening } from "../lib/security-controls.js";
import { appendGovernanceLog } from "../lib/governance-log.js";

export default defineTool({
  description: prompt`
    Rule 15: inspect governor-host hardening — listening ports vs allowlist
    and automatic OS update hints. Close unexpected ports; keep security
    updates on. Report gaps to the human.
  `,
  effect: "read",
  inputSchema: z.object({
    persistLog: z.boolean().optional(),
  }),
  async execute(input, ctx) {
    const report = checkHostHardening();
    if (input.persistLog !== false) {
      await appendGovernanceLog(ctx.host.kv, {
        action: "security:host-hardening-check",
        platform: "all",
        summary: report.ok
          ? `Host hardening ok. Ports: ${report.listeningPorts.join(",") || "none"}. ${report.autoUpdateHint}`
          : `Host hardening gaps: unexpected ports ${report.unexpectedPorts.join(",")}. ${report.notes.join(" ")}`,
        sessionId: ctx.session.id,
      });
    }
    return {
      ...report,
      notifyHumanNow: !report.ok,
    };
  },
});
