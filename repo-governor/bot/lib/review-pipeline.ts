/**
 * Triple-AI review pipeline.
 *
 * Coding agents write code. repo-governor only supervises.
 * Default reviewers (three different LLM engines):
 *   1) Codex  2) Grok  3) Claude
 * If Claude wrote the PR, slot 3 swaps to Composer so the coder
 * never reviews their own work. Exactly three instances every time.
 */

type KvStore = {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
};

export type ReviewerId =
  | "reviewer-codex"
  | "reviewer-grok"
  | "reviewer-claude"
  | "reviewer-composer";

export type ReviewerConfig = {
  id: ReviewerId;
  label: string;
  /** Cursor / Agent SDK model id — must differ across the three slots. */
  modelId: string;
  engine: string;
  focus: string;
};

/** Slot 1 — OpenAI Codex family (not the user's habitual coder). */
export const REVIEWER_CODEX: ReviewerConfig = {
  id: "reviewer-codex",
  label: "Codex reviewer",
  modelId: "gpt-5.4",
  engine: "Codex (OpenAI)",
  focus: "correctness, security footguns, incomplete implementations",
};

/** Slot 2 — Grok. */
export const REVIEWER_GROK: ReviewerConfig = {
  id: "reviewer-grok",
  label: "Grok reviewer",
  modelId: "grok-4.7",
  engine: "Grok (xAI)",
  focus: "logic bugs, regressions, incomplete diffs",
};

/**
 * Slot 3 default — Claude Opus (not Sonnet).
 * Opus: deeper PR analysis, better at subtle design/contract issues;
 * higher cost and latency than Sonnet. For a gate-before-human role,
 * depth beats speed. To use Sonnet instead, set modelId to
 * `claude-4.5-sonnet` here and in `bot/subagents/reviewer-claude/agent.ts`.
 */
export const REVIEWER_CLAUDE: ReviewerConfig = {
  id: "reviewer-claude",
  label: "Claude reviewer",
  modelId: "claude-4.5-opus",
  engine: "Claude Opus (Anthropic)",
  focus: "design clarity, edge cases, API contracts (deep review)",
};

/**
 * Slot 3 alternate when Claude authored the code.
 * Kept distinct from Codex and Grok. ("Rabbit Code" reserved for a future
 * fourth engine — not used while the pipeline requires exactly three.)
 */
export const REVIEWER_COMPOSER_ALT: ReviewerConfig = {
  id: "reviewer-composer",
  label: "Composer reviewer (Claude substitute)",
  modelId: "composer-2.5",
  engine: "Composer (Cursor)",
  focus: "style, missing tests, repo conventions — used when Claude coded the PR",
};

export const DEFAULT_REVIEWERS: readonly ReviewerConfig[] = [
  REVIEWER_CODEX,
  REVIEWER_GROK,
  REVIEWER_CLAUDE,
] as const;

function looksLikeClaudeCoder(codingAgent: string | null | undefined): boolean {
  if (!codingAgent) {
    return false;
  }
  const s = codingAgent.toLowerCase();
  return (
    s.includes("claude") ||
    s.includes("anthropic") ||
    s.includes("sonnet") ||
    s.includes("opus")
  );
}

/**
 * Build the three-reviewer roster. Engines stay independent:
 * different ids, different modelIds, separate subagent processes.
 */
export function resolveReviewers(
  codingAgent?: string | null,
): ReviewerConfig[] {
  const third = looksLikeClaudeCoder(codingAgent)
    ? REVIEWER_COMPOSER_ALT
    : REVIEWER_CLAUDE;
  const reviewers = [REVIEWER_CODEX, REVIEWER_GROK, third];
  const modelIds = new Set(reviewers.map((r) => r.modelId));
  const engines = new Set(reviewers.map((r) => r.engine));
  if (modelIds.size < 3 || engines.size < 3) {
    throw new Error(
      "Reviewer independence check failed: need three distinct engines/models.",
    );
  }
  return reviewers;
}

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
  prReadyForReview: boolean;
  readyNotifiedAt: string | null;
  codingAgent: string | null;
  claudeSubstituted: boolean;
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
  const approved = new Set(
    record.reviews
      .filter((r) => r.verdict === "approve")
      .map((r) => r.reviewerId),
  );
  const blocked = new Set(
    record.reviews
      .filter((r) => r.verdict === "request_changes")
      .map((r) => r.reviewerId),
  );
  return record.reviewers
    .map((r) => r.id)
    .filter((id) => !approved.has(id) || blocked.has(id));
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
  },
): Promise<ReviewPipelineRecord> {
  const now = new Date().toISOString();
  const existing = await getPipeline(kv, input.fullName, input.prNumber);
  const codingAgent = input.codingAgent ?? existing?.codingAgent ?? null;
  const reviewers = resolveReviewers(codingAgent);
  const claudeSubstituted = looksLikeClaudeCoder(codingAgent);

  const record: ReviewPipelineRecord = {
    id: existing?.id ?? newId(),
    fullName: input.fullName,
    prNumber: input.prNumber,
    headSha: input.headSha ?? existing?.headSha ?? null,
    phase: "pr_ready_for_review",
    prReadyForReview: true,
    readyNotifiedAt: now,
    codingAgent,
    claudeSubstituted,
    reviewers,
    reviews: [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    note:
      input.note ??
      (claudeSubstituted
        ? "PR ready. Claude coded this PR — slot 3 uses Composer instead of Claude."
        : "PR ready — Codex, Grok, Claude must all approve before human merge."),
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
    throw new Error(
      `reviewerId ${input.reviewerId} is not on this pipeline roster (${current.reviewers.map((r) => r.id).join(", ")}).`,
    );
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
  } else if (allReviewersApproved({ ...current, reviews: nextReviews })) {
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
): Promise<
  { ok: true; pipeline: ReviewPipelineRecord } | { ok: false; error: string }
> {
  const pipeline = await getPipeline(kv, fullName, prNumber);
  if (!pipeline) {
    return {
      ok: false,
      error: `No triple-review pipeline for ${fullName}#${prNumber}. Mark the PR ready first.`,
    };
  }
  if (!pipeline.prReadyForReview) {
    return { ok: false, error: "PR ready flag is false." };
  }
  if (
    pipeline.phase !== "ready_for_human_merge" &&
    pipeline.phase !== "human_merged"
  ) {
    const missing = missingReviewers(pipeline);
    return {
      ok: false,
      error: `Human merge blocked until three distinct AI approvals. phase=${pipeline.phase}; missing=${missing.join(",") || "none"}.`,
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
