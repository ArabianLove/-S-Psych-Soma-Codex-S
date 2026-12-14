import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { GITHUB_ACCOUNT_OWNER } from "../lib/github-account.js";
import {
  DEFAULT_REVIEW_CHOICES,
  listAvailableReviewers,
  markPrReadyForReview,
  REVIEW_FOCUS_PROMPT,
  type ScmPlatform,
} from "../lib/review-pipeline.js";

export default defineTool({
  description: prompt`
    Flag that a coding agent marked a PR ready for review on GitHub or
    Bitbucket. Pass platform=bitbucket for Bitbucket Cloud (fullName =
    workspace/repo). Review policy:
    - If the user gave an explicit policy (none / exact N / max N) and/or
      named engines, pass reviewMode, reviewLimit, reviewers exactly.
    - If the user said nothing about reviews, omit those fields — the
      tool defaults to exact 3: Grok, Claude Opus, Codex.
    Never invent a different roster when the user was silent; never
    exceed an explicit max; never add reviewers the user forbade.
    If Claude is selected and Claude wrote the code, that slot swaps
    to Composer.
    Rule 16: omit reviewFocus for default (bugs/security/functioning).
    Pass reviewFocus=internal_coherence only when the human explicitly
    asked for a coherence review.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    platform: z
      .enum(["github", "bitbucket"])
      .optional()
      .describe("Defaults to github. Use bitbucket for Bitbucket Cloud PRs."),
    fullName: z
      .string()
      .min(3)
      .max(200)
      .describe(
        `owner/name (GitHub) or workspace/repo (Bitbucket), e.g. ${GITHUB_ACCOUNT_OWNER}/my-repo`,
      ),
    prNumber: z.number().int().positive(),
    headSha: z.string().max(64).optional(),
    codingAgent: z
      .string()
      .max(120)
      .optional()
      .describe("Who wrote the code, e.g. CurCode, Grok Build, Claude."),
    note: z.string().max(1000).optional(),
    reviewMode: z
      .enum(["none", "exact", "max"])
      .optional()
      .describe(
        "User policy. Omit only when the user said nothing → default exact 3 (Grok, Claude, Codex).",
      ),
    reviewLimit: z
      .number()
      .int()
      .min(0)
      .max(5)
      .optional()
      .describe("Exact count or max ceiling. Omit with default."),
    reviewers: z
      .array(z.enum(["codex", "grok", "claude", "rabbit", "codacy"]))
      .max(5)
      .optional()
      .describe(
        "Named engines under the policy. Omit only for silent default (grok,claude,codex) or none. Include rabbit/codacy only when the user asked.",
      ),
    usedDefaultReviewers: z
      .boolean()
      .optional()
      .describe(
        "Set true when applying the silent default (exact 3: Grok, Claude, Codex).",
      ),
    reviewFocus: z
      .enum(["default", "internal_coherence"])
      .optional()
      .describe(
        "Rule 16. Omit or default = bugs/security/functioning only. internal_coherence only if the human explicitly requested it.",
      ),
  }),
  async execute(input, ctx) {
    const platform: ScmPlatform = input.platform ?? "github";
    const [owner] = input.fullName.split("/");
    if (
      platform === "github" &&
      (owner ?? "").toLowerCase() !== GITHUB_ACCOUNT_OWNER.toLowerCase()
    ) {
      return {
        ok: false as const,
        error: `Only ${GITHUB_ACCOUNT_OWNER} repos are in scope for GitHub.`,
      };
    }
    if (!owner) {
      return {
        ok: false as const,
        error: "fullName must be workspace/repo or owner/repo.",
      };
    }

    const userSilent =
      input.reviewMode === undefined &&
      input.reviewLimit === undefined &&
      (input.reviewers === undefined || input.reviewers.length === 0);

    const reviewMode = userSilent ? ("exact" as const) : input.reviewMode;
    const reviewLimit = userSilent ? 3 : input.reviewLimit;
    const reviewers = userSilent
      ? [...DEFAULT_REVIEW_CHOICES]
      : input.reviewers;
    const usedDefault = userSilent || Boolean(input.usedDefaultReviewers);

    if (!userSilent && input.reviewMode === undefined) {
      return {
        ok: false as const,
        error:
          "When the user gave a partial review instruction, pass reviewMode (none|exact|max) explicitly. Omit all review fields only for the silent default of 3.",
        availablePool: listAvailableReviewers(),
      };
    }

    try {
      const record = await markPrReadyForReview(ctx.host.kv, {
        platform,
        fullName: input.fullName,
        prNumber: input.prNumber,
        headSha: input.headSha,
        codingAgent: input.codingAgent,
        note: input.note,
        reviewMode: reviewMode!,
        reviewLimit,
        reviewers,
        reviewFocus: input.reviewFocus,
      });
      const ids = record.reviewers.map((r) => r.id);
      return {
        ok: true as const,
        platform: record.platform,
        prReadyForReview: true as const,
        phase: record.phase,
        pipelineId: record.id,
        fullName: record.fullName,
        prNumber: record.prNumber,
        claudeSubstituted: record.claudeSubstituted,
        usedDefaultReviewers: usedDefault,
        reviewPolicy: record.reviewPolicy,
        reviewFocus: record.reviewFocus,
        reviewFocusReminder: REVIEW_FOCUS_PROMPT[record.reviewFocus],
        selectedChoices: record.selectedChoices,
        reviewers: record.reviewers.map((r) => ({
          id: r.id,
          choice: r.choice,
          label: r.label,
          engine: r.engine,
          modelId: r.modelId,
          focus: r.focus,
        })),
        availablePool: listAvailableReviewers(),
        nextStep:
          ids.length === 0
            ? "No AI reviewers (user policy none/0). Human Approve gate only."
            : `Delegate to ${ids.join(", ")} with Rule 16 scope (${record.reviewFocus}). Then record_ai_review for each.${usedDefault ? " Applied silent default: exact 3 Grok+Claude+Codex." : ""}`,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        ok: false as const,
        error: message,
        availablePool: listAvailableReviewers(),
        hint: "Explicit: reviewMode none|exact|max + limit + reviewers. Silent: omit → default Grok, Claude, Codex. reviewFocus=internal_coherence only if human asked. Set platform=bitbucket for Bitbucket.",
      };
    }
  },
});
