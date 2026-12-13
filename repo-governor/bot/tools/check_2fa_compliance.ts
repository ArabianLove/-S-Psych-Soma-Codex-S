import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { checkTwoFactorPolicy } from "../lib/security-controls.js";

export default defineTool({
  description: prompt`
    Rule 13: verify two-factor authentication expectations for the
    authenticated GitHub user and orgs (2FA mandatory for the human and
    anyone with repo access). Bitbucket/Git: report policy requirement.
    Free read — alert the human on gaps.
  `,
  effect: "read",
  inputSchema: z.object({
    platform: z.enum(["github", "bitbucket", "git", "all"]).optional(),
  }),
  async execute(input, ctx) {
    const platform = input.platform ?? "all";
    const gaps: string[] = [];
    let github: Awaited<ReturnType<typeof checkTwoFactorPolicy>> | null = null;

    if (platform === "github" || platform === "all") {
      try {
        const octokit = await ctx.host.github.getOctokit();
        github = await checkTwoFactorPolicy(octokit);
        gaps.push(...github.gaps);
      } catch (err) {
        gaps.push(
          `GitHub 2FA check failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    if (platform === "bitbucket" || platform === "all") {
      gaps.push(
        "Bitbucket: require 2FA on the Atlassian account for every user with repo access (enable in Atlassian admin; governor cannot flip it via API here).",
      );
    }
    if (platform === "git" || platform === "all") {
      gaps.push(
        "Local Git has no hosted 2FA — access control is OS login / SSH key. Ensure SSH keys are passphrase-protected and OS account uses 2FA where available.",
      );
    }

    return {
      ok: gaps.filter((g) => !g.startsWith("Bitbucket:") && !g.startsWith("Local Git")).length === 0,
      policy:
        "2FA is mandatory for the human owner and anyone with repo access (Rule 13).",
      github,
      gaps,
      notifyHumanNow: gaps.some((g) => g.includes("does not")),
    };
  },
});
