import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  GITHUB_ACCOUNT_OWNER,
  listAccountRepos,
} from "../lib/github-account.js";
import { FULL_PERIMETER_POLICY } from "../lib/platform-scope.js";

export default defineTool({
  description: prompt`
    Discover ALL GitHub repositories reachable by the signed-in user
    (full perimeter — no fixed catalog, no owner exclusion by default).
    Optional owner/query filters only when the user asks. Part of the
    three-platform governance surface with local Git and Bitbucket.
  `,
  effect: "read",
  inputSchema: z.object({
    owner: z
      .string()
      .max(100)
      .optional()
      .describe("Optional owner filter; omit for every accessible GitHub repo."),
    query: z.string().max(120).optional(),
    includeArchived: z.boolean().optional(),
    includeForks: z.boolean().optional(),
    limit: z.number().int().min(1).max(500).optional(),
    offset: z.number().int().min(0).optional(),
  }),
  async execute(input, ctx) {
    try {
      const octokit = await ctx.host.github.getOctokit();
      const result = await listAccountRepos(octokit, {
        owner: input.owner,
        query: input.query,
        includeArchived: input.includeArchived,
        includeForks: input.includeForks,
        limit: input.limit,
        offset: input.offset,
      });
      return {
        ok: true as const,
        ...FULL_PERIMETER_POLICY,
        platform: result.platform,
        ownerFilter: result.ownerFilter,
        preferredOwnerHint: result.preferredOwnerHint ?? GITHUB_ACCOUNT_OWNER,
        totalMatched: result.totalMatched,
        offset: result.offset,
        limit: result.limit,
        hasMore: result.hasMore,
        nextOffset: result.nextOffset,
        repos: result.repos,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        ok: false as const,
        platform: "github" as const,
        error: message,
        hint:
          "GitHub auth missing locally. Hosted Cursor account connection or GITHUB_TOKEN / gh auth is required.",
      };
    }
  },
});
