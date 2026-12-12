import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  GITHUB_ACCOUNT_OWNER,
  getRepoSnapshot,
} from "../lib/github-account.js";

export default defineTool({
  description: prompt`
    Read a live snapshot of one ${GITHUB_ACCOUNT_OWNER} repository:
    description, default branch, open PRs, open issues, and recent
    branch names. Use after list_account_repos when the user picks a
    repo, or when they name one in chat.
  `,
  effect: "read",
  inputSchema: z.object({
    fullName: z
      .string()
      .min(3)
      .max(200)
      .describe(`Repository as owner/name, e.g. ${GITHUB_ACCOUNT_OWNER}/my-repo.`),
  }),
  async execute(input, ctx) {
    try {
      const octokit = await ctx.host.github.getOctokit();
      return await getRepoSnapshot(octokit, input.fullName);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false as const, error: message };
    }
  },
});
