type KvStore = {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
};

export const MUTATION_KINDS = [
  "open_pull_request",
  "close_pull_request",
  "merge_pull_request",
  "create_issue",
  "close_issue",
  "update_issue",
  "delete_branch",
  "change_collaborator_permission",
  /** Local Git working copy — merge a branch into another (needs Approve). */
  "local_git_merge",
  /** Local Git working copy — push (needs Approve; never silent). */
  "local_git_push",
  /**
   * Protect main/master (Rule 4). GitHub: branch protection API.
   * Bitbucket/local: policy + best-effort restrictions.
   */
  "set_branch_protection",
  /** Rule 7 — merge/rebase base into a feature branch (needs Approve). */
  "sync_branch_with_base",
  /** Rule 10 — protect release tags from delete/rewrite (needs Approve). */
  "set_tag_protection",
] as const;

export type MutationKind = (typeof MUTATION_KINDS)[number];

/** Hosting for mutations that go through the human Approve gate. */
export type MutationPlatform = "github" | "bitbucket" | "git";

export type MutationPayload = {
  owner: string;
  repo: string;
  /** PR or issue number when relevant. */
  number?: number;
  title?: string;
  body?: string;
  head?: string;
  base?: string;
  branch?: string;
  /** Collaborator login for permission changes. */
  username?: string;
  /** GitHub collaborator permission: pull | triage | push | maintain | admin */
  permission?: "pull" | "triage" | "push" | "maintain" | "admin";
  /** When true, remove collaborator instead of adding/updating. */
  remove?: boolean;
  /**
   * Bitbucket merge strategy when kind=merge_pull_request.
   * Default: merge_commit.
   */
  mergeStrategy?: "merge_commit" | "squash" | "fast_forward";
  /** Bitbucket: close source branch after merge. */
  closeSourceBranch?: boolean;
  /** Absolute path to a local Git working copy (platform=git). */
  localPath?: string;
  /** Remote name for local_git_push (default origin). */
  remote?: string;
  /**
   * Branch names to protect (Rule 4). Default main+master when omitted
   * for set_branch_protection.
   */
  branches?: string[];
  /** Require a PR / pullrequest before merging into protected branch. */
  requirePullRequest?: boolean;
  /** Block force pushes to protected branches. */
  blockForcePushes?: boolean;
  /** Tag patterns for set_tag_protection (e.g. v*, release-*). */
  tagPatterns?: string[];
  /** When syncing: merge base into head (default) or note-only. */
  syncStrategy?: "merge" | "record_only";
};

export type ApprovalStatus = "pending" | "approved" | "denied" | "cancelled" | "executed";

export type PendingApprovalRecord = {
  id: string;
  status: ApprovalStatus;
  kind: MutationKind;
  /** Defaults to github for legacy records. */
  platform: MutationPlatform;
  fullName: string;
  payload: MutationPayload;
  reason: string;
  createdAt: string;
  updatedAt: string;
  sessionId: string;
  approvedBy?: string | null;
  result?: Record<string, unknown>;
  note?: string | null;
};

const INDEX_KEY = "approval-index:account";

function recordKey(id: string): string {
  return `approval:${id}`;
}

function newId(): string {
  return `apr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function readIndex(kv: KvStore): Promise<string[]> {
  const raw = (await kv.get(INDEX_KEY)) as { ids?: string[] } | undefined;
  return raw?.ids ?? [];
}

async function writeIndex(kv: KvStore, ids: string[]): Promise<void> {
  await kv.put(INDEX_KEY, { ids: ids.slice(-200), updatedAt: new Date().toISOString() });
}

export async function createPendingApproval(
  kv: KvStore,
  input: {
    kind: MutationKind;
    payload: MutationPayload;
    reason: string;
    sessionId: string;
    platform?: MutationPlatform;
  },
): Promise<PendingApprovalRecord> {
  const now = new Date().toISOString();
  const id = newId();
  const fullName = `${input.payload.owner}/${input.payload.repo}`;
  const record: PendingApprovalRecord = {
    id,
    status: "pending",
    kind: input.kind,
    platform: input.platform ?? "github",
    fullName,
    payload: input.payload,
    reason: input.reason,
    createdAt: now,
    updatedAt: now,
    sessionId: input.sessionId,
    approvedBy: null,
    note: null,
  };
  await kv.put(recordKey(id), record);
  const ids = await readIndex(kv);
  ids.push(id);
  await writeIndex(kv, ids);
  return record;
}

export async function getApproval(
  kv: KvStore,
  id: string,
): Promise<PendingApprovalRecord | null> {
  const record = (await kv.get(recordKey(id))) as
    | (PendingApprovalRecord & { platform?: MutationPlatform })
    | undefined;
  if (!record) {
    return null;
  }
  return {
    ...record,
    platform: record.platform ?? "github",
  };
}

export async function listApprovals(
  kv: KvStore,
  options?: { status?: ApprovalStatus; limit?: number },
): Promise<PendingApprovalRecord[]> {
  const ids = await readIndex(kv);
  const limit = Math.min(Math.max(options?.limit ?? 50, 1), 200);
  const out: PendingApprovalRecord[] = [];
  for (const id of [...ids].reverse()) {
    const record = await getApproval(kv, id);
    if (!record) {
      continue;
    }
    if (options?.status && record.status !== options.status) {
      continue;
    }
    out.push(record);
    if (out.length >= limit) {
      break;
    }
  }
  return out;
}

export async function updateApproval(
  kv: KvStore,
  id: string,
  patch: Partial<
    Pick<
      PendingApprovalRecord,
      "status" | "approvedBy" | "result" | "note" | "updatedAt"
    >
  >,
): Promise<PendingApprovalRecord | null> {
  const current = await getApproval(kv, id);
  if (!current) {
    return null;
  }
  const next: PendingApprovalRecord = {
    ...current,
    ...patch,
    updatedAt: patch.updatedAt ?? new Date().toISOString(),
  };
  await kv.put(recordKey(id), next);
  return next;
}
