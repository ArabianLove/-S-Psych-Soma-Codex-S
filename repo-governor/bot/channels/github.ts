import {
  defaultGitHubAuth,
  githubChannel,
} from "@grok/agent-sdk/channels/github";
import { GITHUB_ACCOUNT_OWNER } from "../lib/github-account.js";

/**
 * GitHub wake channel for the whole ArabianLove account.
 *
 * No repository names are hardcoded here. Event watch scope comes from
 * deploy / serve (`repositories` / `--cursor-events-repo`). Conversational
 * governance discovers every accessible repo at call time via tools.
 */
export default githubChannel({
  botName: "repo-governor",
  // Dynamic scope: deploy passes the current ArabianLove repo list.
  cursorAccount: true,
  // Issue wakes are intentional one-shots (not PR session membership).
  continuation: "github.none/v2",

  onPullRequest: (ctx, pr) => {
    if (ctx.repository.owner.toLowerCase() !== GITHUB_ACCOUNT_OWNER.toLowerCase()) {
      return null;
    }
    if (pr.draft) {
      return null;
    }
    if (
      pr.action !== "opened" &&
      pr.action !== "reopened" &&
      pr.action !== "ready_for_review"
    ) {
      return null;
    }
    return { auth: defaultGitHubAuth(ctx) };
  },

  onIssue: (ctx, issue) => {
    if (ctx.repository.owner.toLowerCase() !== GITHUB_ACCOUNT_OWNER.toLowerCase()) {
      return null;
    }
    if (issue.action !== "opened" && issue.action !== "reopened") {
      return null;
    }
    return { auth: defaultGitHubAuth(ctx) };
  },

  onComment: (ctx, comment) => {
    if (ctx.repository.owner.toLowerCase() !== GITHUB_ACCOUNT_OWNER.toLowerCase()) {
      return null;
    }
    const body = comment.body.toLowerCase();
    if (
      !body.includes("@repo-governor") &&
      !body.includes("repo-governor")
    ) {
      return null;
    }
    return { auth: defaultGitHubAuth(ctx), admission: "coalesce" };
  },
});
