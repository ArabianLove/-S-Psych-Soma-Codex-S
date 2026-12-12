import {
  bitbucketChannel,
  defaultBitbucketAuth,
} from "@grok/agent-sdk/channels/bitbucket";
import { REVIEWER_SELECTION_PROMPT } from "../lib/review-pipeline.js";
import { FULL_PERIMETER_POLICY } from "../lib/platform-scope.js";
import { GOVERNANCE_DEFAULTS_PROMPT } from "../lib/governance-defaults.js";

const WAKE_CONTEXT = [
  GOVERNANCE_DEFAULTS_PROMPT,
  REVIEWER_SELECTION_PROMPT,
  FULL_PERIMETER_POLICY.note,
];

/**
 * Bitbucket wake channel — full user perimeter (no hardcoded repo list
 * in source). Deploy / Cursor account supplies the live watch list
 * (up to ~50 event repos); chat tools still discover every accessible
 * Bitbucket repo via list_bitbucket_repos / list_all_governed_repos.
 */
export default bitbucketChannel({
  cursorAccount: true,
  onPullRequest: (ctx, pr) => {
    if (pr.draft) {
      return null;
    }
    if (pr.action !== "created" && pr.action !== "updated") {
      return null;
    }
    return {
      auth: defaultBitbucketAuth(ctx),
      context: WAKE_CONTEXT,
      title: `Bitbucket PR ${ctx.repository.fullName}#${pr.id}`,
    };
  },
  onPullRequestComment: (ctx, comment) => {
    const body = String(
      (comment as { body?: string; content?: { raw?: string } }).body ??
        (comment as { content?: { raw?: string } }).content?.raw ??
        "",
    ).toLowerCase();
    if (
      !body.includes("@repo-governor") &&
      !body.includes("repo-governor")
    ) {
      return null;
    }
    return {
      auth: defaultBitbucketAuth(ctx),
      context: WAKE_CONTEXT,
    };
  },
});
