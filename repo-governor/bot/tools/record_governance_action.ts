import { createHash } from "node:crypto";
import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

function stableKey(
  sessionId: string,
  action: string,
  repos: string[],
  summary: string,
): string {
  const digest = createHash("sha256")
    .update(
      JSON.stringify({
        action,
        repos: [...repos].map((r) => r.toLowerCase()).sort(),
        summary,
      }),
    )
    .digest("hex")
    .slice(0, 24);
  return `governance:${sessionId}:${digest}`;
}

export default defineTool({
  description: prompt`
    Persist a governance decision or oversight note for one or more
    repositories (or the whole account). Call when the user decides
    something: watch a PR, ignore a fork, summarize status, approve a
    plan, or mark follow-up. Does not change GitHub by itself — it
    records intent for later turns. Same action+repos+summary in a
    session is idempotent (returns the existing record).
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
    const repos = input.repos ?? [];
    const key = stableKey(ctx.session.id, input.action, repos, input.summary);
    const existingEntry = (await ctx.host.kv.get(key)) as
      | {
          action: string;
          repos: string[];
          scope: string;
          summary: string;
          nextStep: string | null;
          recordedAt: string;
          sessionId: string;
        }
      | undefined;

    if (existingEntry) {
      return {
        ok: true as const,
        key,
        reused: true as const,
        ...existingEntry,
      };
    }

    const recordedAt = new Date().toISOString();
    const entry = {
      action: input.action,
      repos,
      scope: repos.length > 0 ? "repos" : "account",
      summary: input.summary,
      nextStep: input.nextStep ?? null,
      recordedAt,
      sessionId: ctx.session.id,
    };
    await ctx.host.kv.put(key, entry);

    const logKey = `governance-log:${ctx.session.id}`;
    const existing = (await ctx.host.kv.get(logKey)) as
      | { entries?: string[] }
      | undefined;
    const prior = existing?.entries ?? [];
    const entries = prior.includes(key)
      ? prior
      : [...prior, key].slice(-50);
    await ctx.host.kv.put(logKey, { entries, updatedAt: recordedAt });

    return { ok: true as const, key, reused: false as const, ...entry };
  },
});
