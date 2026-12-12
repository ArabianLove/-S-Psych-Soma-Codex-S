import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { GITHUB_ACCOUNT_OWNER } from "../lib/github-account.js";
import {
  MUTATION_KINDS,
  createPendingApproval,
  type MutationPlatform,
} from "../lib/approval-registry.js";
import { assertReadyForHumanMerge } from "../lib/review-pipeline.js";
import { assertNoPlaintextSecrets } from "../lib/secret-guard.js";

const payloadSchema = z.object({
  owner: z.string().min(1).max(100).optional(),
  repo: z.string().min(1).max(200),
  number: z.number().int().positive().optional(),
  title: z.string().max(500).optional(),
  body: z.string().max(8000).optional(),
  head: z.string().max(200).optional(),
  base: z.string().max(200).optional(),
  branch: z.string().max(200).optional(),
  username: z.string().max(100).optional(),
  permission: z
    .enum(["pull", "triage", "push", "maintain", "admin"])
    .optional(),
  remove: z.boolean().optional(),
  mergeStrategy: z
    .enum(["merge_commit", "squash", "fast_forward"])
    .optional()
    .describe("Bitbucket merge strategy (ignored on GitHub)."),
  closeSourceBranch: z
    .boolean()
    .optional()
    .describe("Bitbucket: close source branch after merge/open."),
  localPath: z
    .string()
    .max(1000)
    .optional()
    .describe("Absolute local Git working-copy path (platform=git)."),
  remote: z
    .string()
    .max(100)
    .optional()
    .describe("Remote name for local_git_push (default origin)."),
  branches: z
    .array(z.string().min(1).max(200))
    .max(20)
    .optional()
    .describe("Branches for set_branch_protection (default main+master)."),
  requirePullRequest: z.boolean().optional(),
  blockForcePushes: z.boolean().optional(),
  tagPatterns: z.array(z.string().min(1).max(100)).max(20).optional(),
  syncStrategy: z.enum(["merge", "record_only"]).optional(),
});

export default defineTool({
  description: prompt`
    Queue a write on GitHub, Bitbucket, or local Git into the human-approval
    registry. Does NOT mutate the host. After this, call
    execute_repo_mutation so a human must Approve before anything runs.
    Absolute merge gate: merge_pull_request / local_git_merge / local_git_push
    always require Approve — for coding agents AND human collaborators /
    any PR or branch origin. Collaborator permission changes also require
    Approve. Read-only tools never need this.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    platform: z
      .enum(["github", "bitbucket", "git"])
      .optional()
      .describe("Defaults to github. bitbucket = Cloud; git = local working copy."),
    kind: z.enum(MUTATION_KINDS),
    reason: z
      .string()
      .min(1)
      .max(1000)
      .describe("Why this change is needed, in plain language for the human."),
    payload: payloadSchema,
  }),
  async execute(input, ctx) {
    const platform: MutationPlatform = input.platform ?? "github";
    const secretCheck = assertNoPlaintextSecrets([
      input.reason,
      input.payload.title,
      input.payload.body,
      input.payload.head,
      input.payload.base,
      input.payload.branch,
    ]);
    if (!secretCheck.ok) {
      return {
        ok: false as const,
        error: secretCheck.error,
        hits: secretCheck.hits,
        rule: "rule-5-no-plaintext-secrets",
      };
    }
    const owner =
      input.payload.owner ||
      (platform === "github"
        ? GITHUB_ACCOUNT_OWNER
        : platform === "git"
          ? "local"
          : "");
    if (!owner) {
      return {
        ok: false as const,
        error:
          platform === "bitbucket"
            ? "Bitbucket mutations need payload.owner (workspace slug)."
            : `Only ${GITHUB_ACCOUNT_OWNER} is in scope.`,
      };
    }
    if (
      platform === "github" &&
      owner.toLowerCase() !== GITHUB_ACCOUNT_OWNER.toLowerCase()
    ) {
      return {
        ok: false as const,
        error: `Only ${GITHUB_ACCOUNT_OWNER} is in scope for GitHub writes.`,
      };
    }
    if (platform === "git") {
      const gitKinds = new Set([
        "local_git_merge",
        "local_git_push",
        "set_branch_protection",
        "sync_branch_with_base",
        "set_tag_protection",
      ]);
      if (!gitKinds.has(input.kind)) {
        return {
          ok: false as const,
          error: `platform=git does not support ${input.kind}.`,
        };
      }
      if (
        (input.kind === "local_git_merge" ||
          input.kind === "local_git_push" ||
          input.kind === "sync_branch_with_base") &&
        !input.payload.localPath
      ) {
        return {
          ok: false as const,
          error: "platform=git needs payload.localPath for merge/push/sync.",
        };
      }
    }
    // Rule 10: never propose a force-push style update to protected branches.
    if (
      input.kind === "local_git_push" &&
      ["main", "master"].includes((input.payload.branch || input.payload.head || "").toLowerCase()) &&
      /force/i.test(input.reason)
    ) {
      return {
        ok: false as const,
        error:
          "Rule 10: force-push to main/master is forbidden. Protected branches cannot be force-pushed.",
        rule: "rule-10-force-push-and-tags",
      };
    }
    if (
      platform !== "git" &&
      (input.kind === "local_git_merge" || input.kind === "local_git_push")
    ) {
      return {
        ok: false as const,
        error: `${input.kind} requires platform=git.`,
      };
    }
    if (input.kind === "merge_pull_request") {
      if (input.payload.number === undefined) {
        return {
          ok: false as const,
          error: "merge_pull_request needs payload.number.",
        };
      }
      if (platform !== "github" && platform !== "bitbucket") {
        return {
          ok: false as const,
          error: "merge_pull_request is for github|bitbucket; use local_git_merge for git.",
        };
      }
      const gate = await assertReadyForHumanMerge(
        ctx.host.kv,
        `${owner}/${input.payload.repo}`,
        input.payload.number,
        platform,
      );
      if (!gate.ok) {
        return {
          ok: false as const,
          error: gate.error,
          hint: "Wait for mark_pr_ready + rostered AI approvals (or none policy), then propose merge. Gate applies to every PR author.",
        };
      }
    }
    const record = await createPendingApproval(ctx.host.kv, {
      kind: input.kind,
      platform,
      reason: input.reason,
      sessionId: ctx.session.id,
      payload: { ...input.payload, owner },
    });
    return {
      ok: true as const,
      status: "pending" as const,
      approvalId: record.id,
      platform: record.platform,
      kind: record.kind,
      fullName: record.fullName,
      reason: record.reason,
      nextStep:
        "Ask the human to approve. Then call execute_repo_mutation with this approvalId. The host will park until they click Approve. No merge or collaborator change runs without that Approve — any author, any platform.",
    };
  },
});
