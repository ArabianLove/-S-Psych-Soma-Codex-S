import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

export default defineTool({
  description: prompt`
    Persist a governance decision or oversight note for one or more
    repositories (or the whole account). Call when the user decides
    something: watch a PR, ignore a fork, summarize status, approve a
    plan, or mark follow-up. Does not change GitHub by itself — it
    records intent for later turns.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    action: z
      .string()
      .min(1)
      .max(120)
      .describe("Short verb phrase, e.g. review-open-prs, summarize-account."),
    repos: z
      .array(z.string().min(3).max(200))
      .max(100)
      .optional()
      .describe("owner/name list; omit or empty means whole-account scope."),
    summary: z.string().min(1).max(2000),
    nextStep: z.string().max(500).optional(),
  }),
  async execute(input, ctx) {
    const recordedAt = new Date().toISOString();
    const entry = {
      action: input.action,
      repos: input.repos ?? [],
      scope: input.repos && input.repos.length > 0 ? "repos" : "account",
      summary: input.summary,
      nextStep: input.nextStep ?? null,
      recordedAt,
      sessionId: ctx.session.id,
    };
    const key = `governance:${ctx.session.id}:${recordedAt}`;
    await ctx.host.kv.put(key, entry);

    const logKey = `governance-log:${ctx.session.id}`;
    const existing = (await ctx.host.kv.get(logKey)) as
      | { entries?: string[] }
      | undefined;
    const entries = [...(existing?.entries ?? []), key].slice(-50);
    await ctx.host.kv.put(logKey, { entries, updatedAt: recordedAt });

    return { ok: true as const, key, ...entry };
  },
});
