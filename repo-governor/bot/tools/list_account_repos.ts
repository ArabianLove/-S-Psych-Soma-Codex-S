import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  GITHUB_ACCOUNT_OWNER,
  listAccountRepos,
} from "../lib/github-account.js";

export default defineTool({
  description: prompt`
    Discover repositories under the governed GitHub account
    (${GITHUB_ACCOUNT_OWNER}) at call time. Never assume a fixed list —
    call this whenever the user asks what repos exist, to search by name,
    or before governing "all" repositories. Returns a live list with
    totalMatched and pagination (offset / hasMore / nextOffset).
  `,
  effect: "read",
  inputSchema: z.object({
    query: z
      .string()
      .max(120)
      .optional()
      .describe("Optional name/description substring filter."),
    includeArchived: z.boolean().optional(),
    includeForks: z.boolean().optional(),
    limit: z.number().int().min(1).max(500).optional(),
    offset: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe("Skip this many matches (use nextOffset from a prior call)."),
  }),
  async execute(input, ctx) {
    try {
      const octokit = await ctx.host.github.getOctokit();
      const result = await listAccountRepos(octokit, {
        owner: GITHUB_ACCOUNT_OWNER,
        query: input.query,
        includeArchived: input.includeArchived,
        includeForks: input.includeForks,
        limit: input.limit,
        offset: input.offset,
      });
      return {
        ok: true as const,
        owner: result.owner,
        totalMatched: result.totalMatched,
        offset: result.offset,
        limit: result.limit,
        hasMore: result.hasMore,
        nextOffset: result.nextOffset,
        note:
          "List is live from GitHub — not a hardcoded catalog. Pass query to narrow; use nextOffset when hasMore.",
        repos: result.repos.map((r) => ({
          fullName: r.fullName,
          private: r.private,
          description: r.description,
          defaultBranch: r.defaultBranch,
          htmlUrl: r.htmlUrl,
          updatedAt: r.updatedAt,
          language: r.language,
          archived: r.archived,
          fork: r.fork,
        })),
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        ok: false as const,
        owner: GITHUB_ACCOUNT_OWNER,
        error: message,
        hint:
          "GitHub auth missing locally. Hosted Cursor account connection or GITHUB_TOKEN / gh auth is required.",
      };
    }
  },
});
