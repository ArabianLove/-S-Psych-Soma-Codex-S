import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  getApproval,
  updateApproval,
  type MutationPlatform,
} from "../lib/approval-registry.js";
import { runRepoMutation } from "../lib/run-mutation.js";
import { runBitbucketMutation } from "../lib/run-bitbucket-mutation.js";
import { runLocalGitMutation } from "../lib/run-local-git-mutation.js";
import {
  assertReadyForHumanMerge,
  markHumanMerged,
} from "../lib/review-pipeline.js";
import { appendGovernanceLog } from "../lib/governance-log.js";
import { assertNoPlaintextSecrets } from "../lib/secret-guard.js";

type Jsonish =
  | string
  | number
  | boolean
  | null
  | Jsonish[]
  | { [key: string]: Jsonish };

function toJsonish(value: unknown): Jsonish {
  return JSON.parse(JSON.stringify(value ?? {})) as Jsonish;
}

type ExecuteResult = {
  ok: boolean;
  approvalId?: string;
  alreadyExecuted?: boolean;
  platform?: MutationPlatform;
  kind?: string;
  fullName?: string;
  approvedBy?: string;
  detail?: Jsonish;
  error?: string;
};

export default defineTool({
  description: prompt`
    Execute a previously proposed GitHub, Bitbucket, or local Git mutation
    after a human approves. ALWAYS requires human approval (playground
    Approve button or POST /v1/session/:id/approvals/:callId). Absolute
    merge gate for every PR/branch origin. Pass approvalId from
    propose_repo_mutation. Never use for read-only work.
  `,
  effect: "write",
  needsApproval: true,
  dryRunResult: ({ approvalId }) => ({
    ok: false,
    dryRun: true,
    approvalId,
    message: "Dry-run: mutation not sent to GitHub, Bitbucket, or local Git.",
  }),
  inputSchema: z.object({
    approvalId: z
      .string()
      .min(3)
      .max(80)
      .describe("Id returned by propose_repo_mutation."),
  }),
  async execute(input, ctx): Promise<ExecuteResult> {
    const pending = await getApproval(ctx.host.kv, input.approvalId);
    if (!pending) {
      return {
        ok: false,
        error: `No approval record for ${input.approvalId}. Propose first.`,
      };
    }
    const platform: MutationPlatform = pending.platform ?? "github";
    if (pending.status === "cancelled" || pending.status === "denied") {
      return {
        ok: false,
        error: `Approval ${input.approvalId} is ${pending.status}; propose again.`,
      };
    }
    if (pending.status === "executed") {
      return {
        ok: true,
        alreadyExecuted: true,
        approvalId: pending.id,
        platform,
        detail: toJsonish(pending.result),
      };
    }

    const approver =
      ctx.approvedBy?.label ??
      ctx.approvedBy?.principalId ??
      ctx.approvedBy?.attributes?.user_id ??
      ctx.session.auth?.label ??
      ctx.session.auth?.principalId ??
      "human";

    await updateApproval(ctx.host.kv, pending.id, {
      status: "approved",
      approvedBy: String(approver),
    });

    const secretCheck = assertNoPlaintextSecrets([
      pending.reason,
      pending.payload.title,
      pending.payload.body,
    ]);
    if (!secretCheck.ok) {
      await updateApproval(ctx.host.kv, pending.id, {
        status: "pending",
        note: secretCheck.error,
      });
      await appendGovernanceLog(ctx.host.kv, {
        action: "blocked-plaintext-secret",
        platform,
        repos: [pending.fullName],
        summary: secretCheck.error,
        sessionId: ctx.session.id,
        relatedApprovalId: pending.id,
      });
      return {
        ok: false,
        approvalId: pending.id,
        platform,
        error: secretCheck.error,
      };
    }

    if (pending.kind === "merge_pull_request") {
      const prNumber = pending.payload.number;
      if (prNumber === undefined) {
        return {
          ok: false,
          approvalId: pending.id,
          platform,
          error: "merge_pull_request payload missing number.",
        };
      }
      if (platform !== "github" && platform !== "bitbucket") {
        return {
          ok: false,
          approvalId: pending.id,
          platform,
          error: "merge_pull_request requires platform github|bitbucket.",
        };
      }
      const gate = await assertReadyForHumanMerge(
        ctx.host.kv,
        pending.fullName,
        prNumber,
        platform,
      );
      if (!gate.ok) {
        await updateApproval(ctx.host.kv, pending.id, {
          status: "pending",
          note: gate.error,
        });
        return {
          ok: false,
          approvalId: pending.id,
          platform,
          error: gate.error,
        };
      }
    }

    try {
      const outcome =
        platform === "bitbucket"
          ? await runBitbucketMutation(pending.kind, pending.payload)
          : platform === "git"
            ? await runLocalGitMutation(pending.kind, pending.payload)
            : await runRepoMutation(
                await ctx.host.github.getOctokit(),
                pending.kind,
                pending.payload,
              );
      if (!outcome.ok) {
        await updateApproval(ctx.host.kv, pending.id, {
          status: "pending",
          note: `Execution failed: ${outcome.error}`,
        });
        return {
          ok: false,
          approvalId: pending.id,
          platform,
          error: outcome.error,
        };
      }
      const detail = toJsonish(outcome.detail);
      await updateApproval(ctx.host.kv, pending.id, {
        status: "executed",
        approvedBy: String(approver),
        result: detail as Record<string, unknown>,
        note: `Executed on ${platform} after human approval.`,
      });
      if (
        pending.kind === "merge_pull_request" &&
        pending.payload.number !== undefined &&
        (platform === "github" || platform === "bitbucket")
      ) {
        await markHumanMerged(
          ctx.host.kv,
          pending.fullName,
          pending.payload.number,
          platform,
        );
      }
      await appendGovernanceLog(ctx.host.kv, {
        action: `executed:${pending.kind}`,
        platform,
        repos: [pending.fullName],
        summary: `Human ${approver} approved ${pending.kind} on ${platform}:${pending.fullName}.`,
        sessionId: ctx.session.id,
        relatedApprovalId: pending.id,
        nextStep: null,
      });
      return {
        ok: true,
        approvalId: pending.id,
        platform,
        kind: pending.kind,
        fullName: pending.fullName,
        approvedBy: String(approver),
        detail,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await updateApproval(ctx.host.kv, pending.id, {
        status: "pending",
        note: `Execution failed: ${message}`,
      });
      return {
        ok: false,
        approvalId: pending.id,
        platform,
        error: message,
      };
    }
  },
});
