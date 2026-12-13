import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { listLocalGitRepos } from "../lib/local-git-repos.js";
import { FULL_PERIMETER_POLICY } from "../lib/platform-scope.js";

export default defineTool({
  description: prompt`
    Discover ALL local Git working copies under configured search roots
    (full Git-platform perimeter on disk). No hardcoded exclude list of
    repos. Roots from GIT_REPO_ROOTS plus defaults (/agent/repos, ~/src, …).
  `,
  effect: "read",
  inputSchema: z.object({
    query: z.string().max(120).optional(),
    limit: z.number().int().min(1).max(2000).optional(),
    offset: z.number().int().min(0).optional(),
    maxDepth: z.number().int().min(1).max(8).optional(),
  }),
  async execute(input) {
    const result = listLocalGitRepos({
      query: input.query,
      limit: input.limit,
      offset: input.offset,
      maxDepth: input.maxDepth,
    });
    return {
      ok: true as const,
      ...FULL_PERIMETER_POLICY,
      ...result,
    };
  },
});
