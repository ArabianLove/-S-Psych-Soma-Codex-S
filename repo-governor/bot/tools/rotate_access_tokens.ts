import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  DEFAULT_TOKEN_TTL_DAYS,
  listTokenLedger,
  rotateDueTokens,
  upsertTokenLedger,
} from "../lib/security-controls.js";
import { appendGovernanceLog } from "../lib/governance-log.js";

export default defineTool({
  description: prompt`
    Rule 11: rotate or extend access-token ledger entries (default 90-day
    TTL). Runs without waiting for the human — refreshes gh auth when
    possible, updates Bitbucket/Cursor ledger metadata. Never prints
    secret values. Call on session start and when tokens are due.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    forceRegisterDefaults: z.boolean().optional(),
    ttlDays: z.number().int().min(1).max(365).optional(),
  }),
  async execute(input, ctx) {
    if (input.forceRegisterDefaults) {
      for (const platform of ["github", "bitbucket", "cursor"] as const) {
        await upsertTokenLedger(ctx.host.kv, {
          platform,
          label: `${platform}-primary`,
          ttlDays: input.ttlDays ?? DEFAULT_TOKEN_TTL_DAYS,
        });
      }
    }
    const result = await rotateDueTokens(ctx.host.kv);
    const ledger = await listTokenLedger(ctx.host.kv);
    await appendGovernanceLog(ctx.host.kv, {
      action: "security:token-rotation",
      platform: "all",
      summary: `Token rotation pass: rotated=${result.rotated.length}, dueWas=${result.due.length}. TTL default ${DEFAULT_TOKEN_TTL_DAYS}d.`,
      sessionId: ctx.session.id,
      nextStep:
        result.notes.length > 0 ? result.notes.slice(0, 3).join(" | ") : null,
    });
    return {
      ok: true as const,
      ttlDaysDefault: input.ttlDays ?? DEFAULT_TOKEN_TTL_DAYS,
      rotatedCount: result.rotated.length,
      dueCount: result.due.length,
      notes: result.notes,
      ledger: ledger.map((e) => ({
        id: e.id,
        platform: e.platform,
        label: e.label,
        issuedAt: e.issuedAt,
        expiresAt: e.expiresAt,
        lastRotatedAt: e.lastRotatedAt,
        status: e.status,
      })),
    };
  },
});
