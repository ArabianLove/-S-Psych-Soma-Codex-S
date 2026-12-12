import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { GITHUB_ACCOUNT_OWNER } from "../lib/github-account.js";
import {
  MUTATION_KINDS,
  createPendingApproval,
} from "../lib/approval-registry.js";
import { assertReadyForHumanMerge } from "../lib/review-pipeline.js";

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
});

export default defineTool({
  description: prompt`
    Queue a GitHub write (open/close/merge PR, create/update/close issue,
    delete branch, change collaborator permission) into the human-approval
    registry. Does NOT change GitHub. After this, call
    execute_repo_mutation with the returned id so a human must Approve
    before anything runs. Read-only tools never need this.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    kind: z.enum(MUTATION_KINDS),
    reason: z
      .string()
      .min(1)
      .max(1000)
      .describe("Why this change is needed, in plain language for the human."),
    payload: payloadSchema,
  }),
  async execute(input, ctx) {
    const owner = input.payload.owner || GITHUB_ACCOUNT_OWNER;
    if (owner.toLowerCase() !== GITHUB_ACCOUNT_OWNER.toLowerCase()) {
      return {
        ok: false as const,
        error: `Only ${GITHUB_ACCOUNT_OWNER} is in scope.`,
      };
    }
    if (input.kind === "merge_pull_request") {
      if (input.payload.number === undefined) {
        return {
          ok: false as const,
          error: "merge_pull_request needs payload.number.",
        };
      }
      const gate = await assertReadyForHumanMerge(
        ctx.host.kv,
        `${owner}/${input.payload.repo}`,
        input.payload.number,
      );
      if (!gate.ok) {
        return {
          ok: false as const,
          error: gate.error,
          hint: "Wait for mark_pr_ready + three AI approvals (Codex, Grok, Claude/Composer).",
        };
      }
    }
    const record = await createPendingApproval(ctx.host.kv, {
      kind: input.kind,
      reason: input.reason,
      sessionId: ctx.session.id,
      payload: { ...input.payload, owner },
    });
    return {
      ok: true as const,
      status: "pending" as const,
      approvalId: record.id,
      kind: record.kind,
      fullName: record.fullName,
      reason: record.reason,
      nextStep:
        "Ask the human to approve. Then call execute_repo_mutation with this approvalId. The host will park until they click Approve.",
    };
  },
});
