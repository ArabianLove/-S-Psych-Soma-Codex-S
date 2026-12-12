/**
 * Triple-AI review pipeline.
 *
 * Coding agents (Grok Build, Claude, CurCode, …) write code.
 * repo-governor only supervises. When a coder marks a PR ready:
 *   1) flag `prReadyForReview`
 *   2) three different AI reviewer instances must approve
 *   3) only then status → ready_for_human_merge
 * Human merge still goes through the approval gate (propose → Approve → execute).
 */

type KvStore = {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
};

export type ReviewerId = "reviewer-grok" | "reviewer-claude" | "reviewer-composer";

export type ReviewerConfig = {
  id: ReviewerId;
  label: string;
  /** Cursor model id — must differ across the three reviewers. */
  modelId: string;
  focus: string;
};

/** Configurable, distinct AI instances. Change modelId here to retarget. */
export const DEFAULT_REVIEWERS: readonly ReviewerConfig[] = [
  {
    id: "reviewer-grok",
    label: "Grok reviewer",
    modelId: "grok-4.7",
    focus: "logic bugs, regressions, incomplete diffs",
  },
  {
    id: "reviewer-claude",
    label: "Claude reviewer",
    modelId: "claude-4.5-sonnet",
    focus: "design clarity, edge cases, API contracts",
  },
  {
    id: "reviewer-composer",
    label: "Composer reviewer",
    modelId: "composer-2.5",
    focus: "style consistency, missing tests, repo conventions",
  },
] as const;

export type PipelinePhase =
  | "idle"
  | "pr_ready_for_review"
  | "ai_reviews_in_progress"
  | "ai_reviews_failed"
  | "ready_for_human_merge"
  | "human_merged";

export type AiReviewVerdict = "approve" | "request_changes" | "comment";

export type AiReviewRecord = {
  reviewerId: ReviewerId;
  modelId: string;
  verdict: AiReviewVerdict;
  summary: string;
  findings: string[];
  recordedAt: string;
};

export type ReviewPipelineRecord = {
  id: string;
  fullName: string;
  prNumber: number;
  headSha: string | null;
  phase: PipelinePhase;
  /** Notification flag: coding agent said the PR is ready. */
  prReadyForReview: boolean;
  readyNotifiedAt: string | null;
  codingAgent: string | null;
  reviewers: ReviewerConfig[];
  reviews: AiReviewRecord[];
  createdAt: string;
  updatedAt: string;
  note: string | null;
};

const INDEX_KEY = "review-pipeline-index";

function pipelineKey(fullName: string, prNumber: number): string {
  return `review-pipeline:${fullName}#${prNumber}`;
}

function newId(): string {
  return `rp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function readIndex(kv: KvStore): Promise<string[]> {
  const raw = (await kv.get(INDEX_KEY)) as { ids?: string[] } | undefined;
  return raw?.ids ?? [];
}

async function writeIndex(kv: KvStore, ids: string[]): Promise<void> {
  await kv.put(INDEX_KEY, {
    ids: ids.slice(-200),
    updatedAt: new Date().toISOString(),
  });
}

export function reviewerById(
  reviewers: readonly ReviewerConfig[],
  id: string,
): ReviewerConfig | undefined {
  return reviewers.find((r) => r.id === id);
}

export function allReviewersApproved(record: ReviewPipelineRecord): boolean {
  const required = new Set(record.reviewers.map((r) => r.id));
  const approved = new Set(
    record.reviews
      .filter((r) => r.verdict === "approve")
      .map((r) => r.reviewerId),
  );
  for (const id of required) {
    if (!approved.has(id)) {
      return false;
    }
  }
  return required.size > 0;
}

export function missingReviewers(record: ReviewPipelineRecord): ReviewerId[] {
  const approvedOrPending = new Set(
    record.reviews
      .filter((r) => r.verdict === "approve")
      .map((r) => r.reviewerId),
  );
  // Any request_changes blocks; still list missing approve slots.
  const requested = new Set(
    record.reviews
      .filter((r) => r.verdict === "request_changes")
      .map((r) => r.reviewerId),
  );
  return record.reviewers
    .map((r) => r.id)
    .filter((id) => !approvedOrPending.has(id) || requested.has(id));
}

export async function getPipeline(
  kv: KvStore,
  fullName: string,
  prNumber: number,
): Promise<ReviewPipelineRecord | null> {
  const record = (await kv.get(pipelineKey(fullName, prNumber))) as
    | ReviewPipelineRecord
    | undefined;
  return record ?? null;
}

export async function markPrReadyForReview(
  kv: KvStore,
  input: {
    fullName: string;
    prNumber: number;
    headSha?: string;
    codingAgent?: string;
    note?: string;
    reviewers?: ReviewerConfig[];
  },
): Promise<ReviewPipelineRecord> {
  const now = new Date().toISOString();
  const existing = await getPipeline(kv, input.fullName, input.prNumber);
  const reviewers = input.reviewers ?? [...DEFAULT_REVIEWERS];
  const modelIds = new Set(reviewers.map((r) => r.modelId));
  if (modelIds.size < reviewers.length) {
    throw new Error(
      "Each reviewer instance must use a different modelId (diversity gate).",
    );
  }
  if (reviewers.length !== 3) {
    throw new Error("Review pipeline requires exactly three reviewer instances.");
  }

  const record: ReviewPipelineRecord = {
    id: existing?.id ?? newId(),
    fullName: input.fullName,
    prNumber: input.prNumber,
    headSha: input.headSha ?? existing?.headSha ?? null,
    phase: "pr_ready_for_review",
    prReadyForReview: true,
    readyNotifiedAt: now,
    codingAgent: input.codingAgent ?? existing?.codingAgent ?? null,
    reviewers,
    reviews: [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    note:
      input.note ??
      existing?.note ??
      "Coding agent marked PR ready — triple AI review required before human merge.",
  };

  await kv.put(pipelineKey(input.fullName, input.prNumber), record);
  const ids = await readIndex(kv);
  const key = `${input.fullName}#${input.prNumber}`;
  if (!ids.includes(key)) {
    ids.push(key);
    await writeIndex(kv, ids);
  }
  return record;
}

export async function recordAiReview(
  kv: KvStore,
  input: {
    fullName: string;
    prNumber: number;
    reviewerId: ReviewerId;
    verdict: AiReviewVerdict;
    summary: string;
    findings?: string[];
  },
): Promise<ReviewPipelineRecord> {
  const current = await getPipeline(kv, input.fullName, input.prNumber);
  if (!current) {
    throw new Error(
      `No pipeline for ${input.fullName}#${input.prNumber}. Call mark_pr_ready first.`,
    );
  }
  if (!current.prReadyForReview) {
    throw new Error("PR is not flagged ready for review yet.");
  }
  const cfg = reviewerById(current.reviewers, input.reviewerId);
  if (!cfg) {
    throw new Error(`Unknown reviewerId ${input.reviewerId}`);
  }

  const now = new Date().toISOString();
  const nextReviews = current.reviews.filter(
    (r) => r.reviewerId !== input.reviewerId,
  );
  nextReviews.push({
    reviewerId: input.reviewerId,
    modelId: cfg.modelId,
    verdict: input.verdict,
    summary: input.summary,
    findings: input.findings ?? [],
    recordedAt: now,
  });

  let phase: PipelinePhase = "ai_reviews_in_progress";
  if (nextReviews.some((r) => r.verdict === "request_changes")) {
    phase = "ai_reviews_failed";
  } else if (
    allReviewersApproved({ ...current, reviews: nextReviews })
  ) {
    phase = "ready_for_human_merge";
  }

  const next: ReviewPipelineRecord = {
    ...current,
    reviews: nextReviews,
    phase,
    updatedAt: now,
  };
  await kv.put(pipelineKey(input.fullName, input.prNumber), next);
  return next;
}

export async function assertReadyForHumanMerge(
  kv: KvStore,
  fullName: string,
  prNumber: number,
): Promise<{ ok: true; pipeline: ReviewPipelineRecord } | { ok: false; error: string }> {
  const pipeline = await getPipeline(kv, fullName, prNumber);
  if (!pipeline) {
    return {
      ok: false,
      error: `No triple-review pipeline for ${fullName}#${prNumber}. Coding agent must mark the PR ready first.`,
    };
  }
  if (!pipeline.prReadyForReview) {
    return { ok: false, error: "PR ready flag is false." };
  }
  if (pipeline.phase !== "ready_for_human_merge" && pipeline.phase !== "human_merged") {
    const missing = missingReviewers(pipeline);
    return {
      ok: false,
      error: `Human merge blocked until three distinct AI approvals. phase=${pipeline.phase}; missing=${missing.join(",") || "none (check request_changes)"}.`,
    };
  }
  return { ok: true, pipeline };
}

export async function markHumanMerged(
  kv: KvStore,
  fullName: string,
  prNumber: number,
): Promise<void> {
  const current = await getPipeline(kv, fullName, prNumber);
  if (!current) {
    return;
  }
  await kv.put(pipelineKey(fullName, prNumber), {
    ...current,
    phase: "human_merged",
    updatedAt: new Date().toISOString(),
  });
}

export async function listPipelines(
  kv: KvStore,
  limit = 50,
): Promise<ReviewPipelineRecord[]> {
  const ids = await readIndex(kv);
  const out: ReviewPipelineRecord[] = [];
  for (const id of [...ids].reverse()) {
    const [fullName, num] = id.split("#");
    if (!fullName || !num) {
      continue;
    }
    const record = await getPipeline(kv, fullName, Number(num));
    if (record) {
      out.push(record);
    }
    if (out.length >= limit) {
      break;
    }
  }
  return out;
}
