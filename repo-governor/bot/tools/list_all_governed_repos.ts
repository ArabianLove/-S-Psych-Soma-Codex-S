import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { listAccountRepos } from "../lib/github-account.js";
import { listBitbucketRepos } from "../lib/bitbucket-account.js";
import { listLocalGitRepos } from "../lib/local-git-repos.js";
import { FULL_PERIMETER_POLICY } from "../lib/platform-scope.js";
import { autoloadCredentials } from "../lib/credential-autoload.js";

export default defineTool({
  description: prompt`
    Discover the FULL governance perimeter in one call: every accessible
    repository on GitHub, local Git, and Bitbucket. No repo is excluded
    by default. Use when the user asks what is governed or to inventory
    all platforms.
  `,
  effect: "read",
  inputSchema: z.object({
    query: z.string().max(120).optional(),
    limitPerPlatform: z.number().int().min(1).max(500).optional(),
  }),
  async execute(input, ctx) {
    autoloadCredentials();
    const limit = input.limitPerPlatform ?? 100;
    const query = input.query;

    let github: Awaited<ReturnType<typeof listAccountRepos>> | {
      error: string;
    };
    try {
      const octokit = await ctx.host.github.getOctokit();
      github = await listAccountRepos(octokit, { query, limit, offset: 0 });
    } catch (err) {
      github = {
        error: err instanceof Error ? err.message : String(err),
      };
    }

    const bitbucket = await listBitbucketRepos({ query, limit, offset: 0 });
    const git = listLocalGitRepos({ query, limit, offset: 0 });

    const githubCount =
      "error" in github ? 0 : github.totalMatched;
    const bitbucketCount = bitbucket.error ? 0 : bitbucket.totalMatched;

    return {
      ok: true as const,
      ...FULL_PERIMETER_POLICY,
      totals: {
        github: githubCount,
        git: git.totalMatched,
        bitbucket: bitbucketCount,
        combined: githubCount + git.totalMatched + bitbucketCount,
      },
      github:
        "error" in github
          ? { ok: false as const, error: github.error }
          : {
              ok: true as const,
              totalMatched: github.totalMatched,
              hasMore: github.hasMore,
              nextOffset: github.nextOffset,
              repos: github.repos,
            },
      git: {
        ok: true as const,
        totalMatched: git.totalMatched,
        hasMore: git.hasMore,
        nextOffset: git.nextOffset,
        rootsSearched: git.rootsSearched,
        repos: git.repos,
      },
      bitbucket: bitbucket.error
        ? { ok: false as const, error: bitbucket.error }
        : {
            ok: true as const,
            totalMatched: bitbucket.totalMatched,
            hasMore: bitbucket.hasMore,
            nextOffset: bitbucket.nextOffset,
            repos: bitbucket.repos,
          },
    };
  },
});
