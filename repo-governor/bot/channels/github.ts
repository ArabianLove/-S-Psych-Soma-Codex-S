import {
  defaultGitHubAuth,
  githubChannel,
} from "@grok/agent-sdk/channels/github";
import { REVIEWER_SELECTION_PROMPT } from "../lib/review-pipeline.js";
import { FULL_PERIMETER_POLICY } from "../lib/platform-scope.js";
import { GOVERNANCE_DEFAULTS_PROMPT } from "../lib/governance-defaults.js";

const WAKE_CONTEXT = [
  GOVERNANCE_DEFAULTS_PROMPT,
  REVIEWER_SELECTION_PROMPT,
  FULL_PERIMETER_POLICY.note,
];

/**
 * GitHub wake channel — full user perimeter. No repository names are
 * hardcoded. Event watch scope comes from deploy / Cursor account
 * (up to ~50). Chat tools discover every accessible GitHub repo.
 */
export default githubChannel({
  botName: "repo-governor",
  cursorAccount: true,
  continuation: "github.none/v2",

  onPullRequest: (ctx, pr) => {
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
    return {
      auth: defaultGitHubAuth(ctx),
      context: WAKE_CONTEXT,
      title: `PR #${pr.number} ${ctx.repository.owner}/${ctx.repository.name}`,
    };
  },

  onIssue: (ctx, issue) => {
    if (issue.action !== "opened" && issue.action !== "reopened") {
      return null;
    }
    return {
      auth: defaultGitHubAuth(ctx),
      context: WAKE_CONTEXT,
    };
  },

  onComment: (ctx, comment) => {
    const body = comment.body.toLowerCase();
    if (
      !body.includes("@repo-governor") &&
      !body.includes("repo-governor")
    ) {
      return null;
    }
    return {
      auth: defaultGitHubAuth(ctx),
      admission: "coalesce" as const,
      context: WAKE_CONTEXT,
    };
  },
});
