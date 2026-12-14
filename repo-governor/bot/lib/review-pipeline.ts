/**
 * Review pipeline — the user sets the review policy every time.
 *
 * Pool (selectable only when the user allows reviews):
 *   Codex | Grok | Claude Opus (Sonnet configurable) | Rabbit Code | Codacy
 *
 * Policy modes (user-decided, never invented by the governor):
 *   - none / 0 — skip AI reviews
 *   - exact N — run exactly those named reviewers (1–5)
 *   - max N — user picks up to N reviewers; never exceed the ceiling
 *
 * If Claude is selected and Claude wrote the PR, that slot swaps to Composer.
 */

type KvStore = {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
};

export type ReviewerId =
  | "reviewer-codex"
  | "reviewer-grok"
  | "reviewer-claude"
  | "reviewer-composer"
  | "reviewer-rabbit"
  | "reviewer-codacy";

export type ReviewerChoice =
  | "codex"
  | "grok"
  | "claude"
  | "rabbit"
  | "codacy";

export const REVIEWER_CHOICES: readonly ReviewerChoice[] = [
  "codex",
  "grok",
  "claude",
  "rabbit",
  "codacy",
] as const;

export const POOL_SIZE = REVIEWER_CHOICES.length;

/**
 * Silent default when the user gives no review instruction:
 * exact 3 — Codex, Grok, Claude. Never used if the user set none/exact/max
 * or named a different roster.
 */
/** Default roster order: Grok, Claude, Codex. */
export const DEFAULT_REVIEW_CHOICES: readonly ReviewerChoice[] = [
  "grok",
  "claude",
  "codex",
] as const;

/** User policy for how many reviews are allowed this time. */
export type ReviewLimitMode = "none" | "exact" | "max";

export type ReviewLimitPolicy = {
  mode: ReviewLimitMode;
  /**
   * For exact: must equal reviewers.length.
   * For max: ceiling 0–5 (0 means none).
   * For none: always 0.
   */
  limit: number;
};

export const DEFAULT_REVIEW_POLICY: ReviewLimitPolicy = {
  mode: "exact",
  limit: 3,
};

export type ReviewerConfig = {
  id: ReviewerId;
  label: string;
  modelId: string;
  engine: string;
  focus: string;
  choice: ReviewerChoice;
};

/** Rule 16 — default vs explicit coherence review. */
export type ReviewFocus = "default" | "internal_coherence";

export const DEFAULT_REVIEW_FOCUS: ReviewFocus = "default";

export const REVIEW_FOCUS_PROMPT: Record<ReviewFocus, string> = {
  default:
    "Rule 16 default: only bugs, security, overall functioning. No style rewrites, no architectural impositions, no over-interpretation.",
  internal_coherence:
    "Rule 16 coherence mode (human opted in): also assess internal consistency of patterns/structure. Still no personal architectural rewrite for taste alone.",
};

export const REVIEWER_CODEX: ReviewerConfig = {
  id: "reviewer-codex",
  label: "Codex reviewer",
  modelId: "gpt-5.4",
  engine: "Codex (OpenAI)",
  focus: "bugs, security footguns, overall functioning (Rule 16 default)",
  choice: "codex",
};

export const REVIEWER_GROK: ReviewerConfig = {
  id: "reviewer-grok",
  label: "Grok reviewer",
  modelId: "grok-4.7",
  engine: "Grok (xAI)",
  focus: "logic bugs, regressions, broken paths (Rule 16 default)",
  choice: "grok",
};

/**
 * Claude Opus default. To use Sonnet, set modelId to `claude-4.5-sonnet`
 * here and in `bot/subagents/reviewer-claude/agent.ts`.
 */
export const REVIEWER_CLAUDE: ReviewerConfig = {
  id: "reviewer-claude",
  label: "Claude reviewer",
  modelId: "claude-4.5-opus",
  engine: "Claude Opus (Anthropic)",
  focus:
    "bugs, security, functioning via edge cases/API breakage (Rule 16; no architecture rewrite)",
  choice: "claude",
};

export const REVIEWER_COMPOSER_ALT: ReviewerConfig = {
  id: "reviewer-composer",
  label: "Composer reviewer (Claude substitute)",
  modelId: "composer-2.5",
  engine: "Composer (Cursor)",
  focus:
    "bugs, security, functioning / critical missing tests (Rule 16; no style rewrite)",
  choice: "claude",
};

export const REVIEWER_RABBIT: ReviewerConfig = {
  id: "reviewer-rabbit",
  label: "Rabbit Code reviewer",
  modelId: "gemini-3.1-pro",
  engine: "Rabbit Code",
  focus:
    "bugs/security/functioning that surface as unclear or duplicated broken paths (Rule 16)",
  choice: "rabbit",
};

export const REVIEWER_CODACY: ReviewerConfig = {
  id: "reviewer-codacy",
  label: "Codacy reviewer",
  modelId: "gpt-5.4-mini",
  engine: "Codacy",
  focus:
    "security smells and complexity that causes bugs/breakage (Rule 16; not style nits)",
  choice: "codacy",
};

const POOL: Record<ReviewerChoice, ReviewerConfig> = {
  codex: REVIEWER_CODEX,
  grok: REVIEWER_GROK,
  claude: REVIEWER_CLAUDE,
  rabbit: REVIEWER_RABBIT,
  codacy: REVIEWER_CODACY,
};

const REVIEWER_BY_ID: Record<ReviewerId, ReviewerConfig> = {
  "reviewer-codex": REVIEWER_CODEX,
  "reviewer-grok": REVIEWER_GROK,
  "reviewer-claude": REVIEWER_CLAUDE,
  "reviewer-composer": REVIEWER_COMPOSER_ALT,
  "reviewer-rabbit": REVIEWER_RABBIT,
  "reviewer-codacy": REVIEWER_CODACY,
};

/** Refresh stale focus/label/model strings from current reviewer configs. */
export function refreshReviewerConfigs(
  reviewers: readonly ReviewerConfig[],
): ReviewerConfig[] {
  return reviewers.map((r) => {
    const current = REVIEWER_BY_ID[r.id];
    if (!current) {
      return r;
    }
    return {
      ...r,
      label: current.label,
      modelId: current.modelId,
      engine: current.engine,
      focus: current.focus,
      choice: current.choice,
    };
  });
}

export function listAvailableReviewers(): Array<{
  choice: ReviewerChoice;
  id: ReviewerId;
  label: string;
  engine: string;
  modelId: string;
  focus: string;
}> {
  return REVIEWER_CHOICES.map((choice) => {
    const r = POOL[choice];
    return {
      choice: r.choice,
      id: r.id,
      label: r.label,
      engine: r.engine,
      modelId: r.modelId,
      focus: r.focus,
    };
  });
}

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

export function normalizeReviewerChoices(
  raw: readonly string[],
): { ok: true; choices: ReviewerChoice[] } | { ok: false; error: string } {
  const seen = new Set<ReviewerChoice>();
  const choices: ReviewerChoice[] = [];
  for (const item of raw) {
    const key = item.trim().toLowerCase() as ReviewerChoice;
    if (!(key in POOL)) {
      return {
        ok: false,
        error: `Unknown reviewer "${item}". Valid: codex, grok, claude, rabbit, codacy.`,
      };
    }
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    choices.push(key);
  }
  return { ok: true, choices };
}

export function normalizeReviewLimit(
  input: {
    mode: ReviewLimitMode;
    limit?: number;
  },
): { ok: true; policy: ReviewLimitPolicy } | { ok: false; error: string } {
  if (input.mode === "none") {
    return { ok: true, policy: { mode: "none", limit: 0 } };
  }
  const limit = input.limit;
  if (limit === undefined || !Number.isInteger(limit)) {
    return {
      ok: false,
      error: `For mode "${input.mode}" you must set integer limit 0–${POOL_SIZE}.`,
    };
  }
  if (limit < 0 || limit > POOL_SIZE) {
    return {
      ok: false,
      error: `limit must be 0–${POOL_SIZE} (got ${limit}).`,
    };
  }
  if (input.mode === "exact" && limit === 0) {
    return { ok: true, policy: { mode: "none", limit: 0 } };
  }
  if (input.mode === "max" && limit === 0) {
    return { ok: true, policy: { mode: "none", limit: 0 } };
  }
  return { ok: true, policy: { mode: input.mode, limit } };
}

/**
 * Enforce the user policy against the chosen roster. Never exceeds max;
 * exact must match; none must be empty.
 */
export function enforceReviewPolicy(
  policy: ReviewLimitPolicy,
  choices: readonly ReviewerChoice[],
): { ok: true } | { ok: false; error: string } {
  const n = choices.length;
  if (policy.mode === "none") {
    if (n !== 0) {
      return {
        ok: false,
        error: `Policy is none/0 reviews — refuse ${n} selected reviewers.`,
      };
    }
    return { ok: true };
  }
  if (policy.mode === "exact") {
    if (n !== policy.limit) {
      return {
        ok: false,
        error: `Policy exact=${policy.limit} but got ${n} reviewers. Match exactly.`,
      };
    }
    return { ok: true };
  }
  // max
  if (n > policy.limit) {
    return {
      ok: false,
      error: `Policy max=${policy.limit} — refusing ${n} reviewers. Stay within the ceiling.`,
    };
  }
  return { ok: true };
}

export function resolveReviewers(
  codingAgent: string | null | undefined,
  choices: readonly ReviewerChoice[],
): ReviewerConfig[] {
  const normalized = normalizeReviewerChoices([...choices]);
  if (!normalized.ok) {
    throw new Error(normalized.error);
  }

  const claudeCoded = looksLikeClaudeCoder(codingAgent);
  const reviewers: ReviewerConfig[] = normalized.choices.map((choice) => {
    if (choice === "claude" && claudeCoded) {
      return REVIEWER_COMPOSER_ALT;
    }
    return POOL[choice];
  });

  if (reviewers.length === 0) {
    return reviewers;
  }

  const modelIds = new Set(reviewers.map((r) => r.modelId));
  const engines = new Set(reviewers.map((r) => r.engine));
  if (modelIds.size < reviewers.length || engines.size < reviewers.length) {
    throw new Error(
      "Reviewer independence check failed: each selected slot needs a distinct engine/model.",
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

/** SCM hosting for formal PR pipelines (local Git has no PR merge gate). */
export type ScmPlatform = "github" | "bitbucket";

export type ReviewPipelineRecord = {
  id: string;
  platform: ScmPlatform;
  fullName: string;
  prNumber: number;
  headSha: string | null;
  phase: PipelinePhase;
  prReadyForReview: boolean;
  readyNotifiedAt: string | null;
  codingAgent: string | null;
  claudeSubstituted: boolean;
  reviewPolicy: ReviewLimitPolicy;
  /** Rule 16: default bugs/security/function vs explicit coherence. */
  reviewFocus: ReviewFocus;
  selectedChoices: ReviewerChoice[];
  reviewers: ReviewerConfig[];
  reviews: AiReviewRecord[];
  createdAt: string;
  updatedAt: string;
  note: string | null;
};

const INDEX_KEY = "review-pipeline-index";

export function pipelineKey(
  platform: ScmPlatform,
  fullName: string,
  prNumber: number,
): string {
  return `review-pipeline:${platform}:${fullName}#${prNumber}`;
}

function indexId(
  platform: ScmPlatform,
  fullName: string,
  prNumber: number,
): string {
  return `${platform}:${fullName}#${prNumber}`;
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
  if (record.reviewers.length === 0) {
    return true;
  }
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
  if (record.reviewers.length === 0) {
    return [];
  }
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

function hydratePipeline(
  raw: ReviewPipelineRecord | undefined | null,
): ReviewPipelineRecord | null {
  if (!raw) {
    return null;
  }
  return {
    ...raw,
    reviewFocus: raw.reviewFocus ?? DEFAULT_REVIEW_FOCUS,
    reviewers: refreshReviewerConfigs(raw.reviewers ?? []),
  };
}

export async function getPipeline(
  kv: KvStore,
  fullName: string,
  prNumber: number,
  platform: ScmPlatform = "github",
): Promise<ReviewPipelineRecord | null> {
  const primary = (await kv.get(pipelineKey(platform, fullName, prNumber))) as
    | ReviewPipelineRecord
    | undefined;
  if (primary) {
    return hydratePipeline(primary);
  }
  // Legacy keys (pre-platform) for GitHub only.
  if (platform === "github") {
    const legacy = (await kv.get(
      `review-pipeline:${fullName}#${prNumber}`,
    )) as ReviewPipelineRecord | undefined;
    return hydratePipeline(legacy ?? null);
  }
  return null;
}

function defaultNote(
  policy: ReviewLimitPolicy,
  choices: ReviewerChoice[],
  claudeSubstituted: boolean,
): string {
  if (policy.mode === "none" || policy.limit === 0) {
    return "PR ready — user set no AI reviews. Human merge gate only.";
  }
  const policyText =
    policy.mode === "exact"
      ? `exact ${policy.limit}`
      : `max ${policy.limit}`;
  const list = choices.length > 0 ? choices.join(", ") : "(none selected yet)";
  const swap = claudeSubstituted
    ? " Claude was selected but Claude coded this PR — that slot uses Composer."
    : "";
  return `PR ready — user policy ${policyText}; selected (${choices.length}): ${list}.${swap}`;
}

export function normalizeReviewFocus(
  raw: string | undefined | null,
): { ok: true; focus: ReviewFocus } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === "") {
    return { ok: true, focus: DEFAULT_REVIEW_FOCUS };
  }
  if (raw === "default" || raw === "internal_coherence") {
    return { ok: true, focus: raw };
  }
  return {
    ok: false,
    error:
      'reviewFocus must be "default" or "internal_coherence" (Rule 16). Omit for default.',
  };
}

export async function markPrReadyForReview(
  kv: KvStore,
  input: {
    platform?: ScmPlatform;
    fullName: string;
    prNumber: number;
    headSha?: string;
    codingAgent?: string;
    note?: string;
    /** User policy: none | exact | max — required every time. */
    reviewMode: ReviewLimitMode;
    /** Ceiling or exact count (0–5). Required for exact/max; ignored for none. */
    reviewLimit?: number;
    /**
     * Named engines under the policy. Empty only when none/0.
     * For max: length must be ≤ limit. For exact: length must equal limit.
     */
    reviewers?: readonly string[];
    /**
     * Rule 16. Omit → default (bugs/security/function). Set
     * internal_coherence only when the human explicitly asked.
     */
    reviewFocus?: ReviewFocus;
  },
): Promise<ReviewPipelineRecord> {
  const platform: ScmPlatform = input.platform ?? "github";
  const policyResult = normalizeReviewLimit({
    mode: input.reviewMode,
    limit: input.reviewMode === "none" ? 0 : input.reviewLimit,
  });
  if (!policyResult.ok) {
    throw new Error(policyResult.error);
  }
  const policy = policyResult.policy;

  const focusResult = normalizeReviewFocus(input.reviewFocus);
  if (!focusResult.ok) {
    throw new Error(focusResult.error);
  }
  const reviewFocus = focusResult.focus;

  const choiceResult = normalizeReviewerChoices(input.reviewers ?? []);
  if (!choiceResult.ok) {
    throw new Error(choiceResult.error);
  }
  const enforced = enforceReviewPolicy(policy, choiceResult.choices);
  if (!enforced.ok) {
    throw new Error(enforced.error);
  }

  // max with empty selection is allowed only if limit is 0 (already none);
  // otherwise the user must still name who runs (governor never invents).
  if (policy.mode === "max" && policy.limit > 0 && choiceResult.choices.length === 0) {
    throw new Error(
      `Policy max=${policy.limit}: name 1–${policy.limit} reviewers explicitly. The governor will not pick them.`,
    );
  }
  if (policy.mode === "exact" && policy.limit > 0 && choiceResult.choices.length === 0) {
    throw new Error(
      `Policy exact=${policy.limit}: name exactly ${policy.limit} reviewers. The governor will not pick them.`,
    );
  }

  const now = new Date().toISOString();
  const existing = await getPipeline(
    kv,
    input.fullName,
    input.prNumber,
    platform,
  );
  const codingAgent = input.codingAgent ?? existing?.codingAgent ?? null;
  const reviewers = resolveReviewers(codingAgent, choiceResult.choices);
  const claudeSubstituted =
    choiceResult.choices.includes("claude") &&
    looksLikeClaudeCoder(codingAgent);

  const noAi = reviewers.length === 0;
  const record: ReviewPipelineRecord = {
    id: existing?.id ?? newId(),
    platform,
    fullName: input.fullName,
    prNumber: input.prNumber,
    headSha: input.headSha ?? existing?.headSha ?? null,
    phase: noAi ? "ready_for_human_merge" : "pr_ready_for_review",
    prReadyForReview: true,
    readyNotifiedAt: now,
    codingAgent,
    claudeSubstituted,
    reviewPolicy: policy,
    reviewFocus,
    selectedChoices: choiceResult.choices,
    reviewers,
    reviews: [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    note:
      input.note ??
      defaultNote(policy, choiceResult.choices, claudeSubstituted),
  };

  await kv.put(pipelineKey(platform, input.fullName, input.prNumber), record);
  const ids = await readIndex(kv);
  const key = indexId(platform, input.fullName, input.prNumber);
  if (!ids.includes(key)) {
    ids.push(key);
    await writeIndex(kv, ids);
  }
  return record;
}

export async function recordAiReview(
  kv: KvStore,
  input: {
    platform?: ScmPlatform;
    fullName: string;
    prNumber: number;
    reviewerId: ReviewerId;
    verdict: AiReviewVerdict;
    summary: string;
    findings?: string[];
  },
): Promise<ReviewPipelineRecord> {
  const platform: ScmPlatform =
    input.platform ?? "github";
  const current = await getPipeline(
    kv,
    input.fullName,
    input.prNumber,
    platform,
  );
  if (!current) {
    throw new Error(
      `No pipeline for ${platform}:${input.fullName}#${input.prNumber}. Call mark_pr_ready first.`,
    );
  }
  if (!current.prReadyForReview) {
    throw new Error("PR is not flagged ready for review yet.");
  }
  if (current.reviewers.length === 0) {
    throw new Error(
      "User policy is no AI reviews — do not record AI reviewer verdicts.",
    );
  }
  const cfg = reviewerById(current.reviewers, input.reviewerId);
  if (!cfg) {
    throw new Error(
      `reviewerId ${input.reviewerId} is not on this pipeline roster (${current.reviewers.map((r) => r.id).join(", ")}). Roster comes only from the user's explicit selection under their limit policy.`,
    );
  }

  // Hard ceiling: never accept more distinct reviewers than policy allows.
  const distinctAfter = new Set([
    ...current.reviews.map((r) => r.reviewerId),
    input.reviewerId,
  ]);
  if (
    current.reviewPolicy.mode === "max" &&
    distinctAfter.size > current.reviewPolicy.limit
  ) {
    throw new Error(
      `Refusing review — would exceed user max=${current.reviewPolicy.limit}.`,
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
    platform: current.platform ?? platform,
    reviews: nextReviews,
    phase,
    updatedAt: now,
  };
  await kv.put(
    pipelineKey(next.platform, input.fullName, input.prNumber),
    next,
  );
  return next;
}

export async function assertReadyForHumanMerge(
  kv: KvStore,
  fullName: string,
  prNumber: number,
  platform: ScmPlatform = "github",
): Promise<
  { ok: true; pipeline: ReviewPipelineRecord } | { ok: false; error: string }
> {
  const pipeline = await getPipeline(kv, fullName, prNumber, platform);
  if (!pipeline) {
    return {
      ok: false,
      error: `No review pipeline for ${platform}:${fullName}#${prNumber}. Mark the PR ready first with an explicit review policy.`,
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
      error: `Human merge blocked until user-selected AI approvals finish. phase=${pipeline.phase}; missing=${missing.join(",") || "none"}.`,
    };
  }
  return { ok: true, pipeline };
}

export async function markHumanMerged(
  kv: KvStore,
  fullName: string,
  prNumber: number,
  platform: ScmPlatform = "github",
): Promise<void> {
  const current = await getPipeline(kv, fullName, prNumber, platform);
  if (!current) {
    return;
  }
  const nextPlatform = current.platform ?? platform;
  await kv.put(pipelineKey(nextPlatform, fullName, prNumber), {
    ...current,
    platform: nextPlatform,
    phase: "human_merged",
    updatedAt: new Date().toISOString(),
  });
}

function parseIndexId(id: string): {
  platform: ScmPlatform;
  fullName: string;
  prNumber: number;
} | null {
  // New: github:owner/repo#12  or  bitbucket:ws/repo#12
  const modern = /^(github|bitbucket):(.+)#(\d+)$/.exec(id);
  if (modern) {
    return {
      platform: modern[1] as ScmPlatform,
      fullName: modern[2]!,
      prNumber: Number(modern[3]),
    };
  }
  // Legacy: owner/repo#12 → github
  const legacy = /^(.+)#(\d+)$/.exec(id);
  if (legacy) {
    return {
      platform: "github",
      fullName: legacy[1]!,
      prNumber: Number(legacy[2]),
    };
  }
  return null;
}

export async function listPipelines(
  kv: KvStore,
  limit = 50,
): Promise<ReviewPipelineRecord[]> {
  const ids = await readIndex(kv);
  const out: ReviewPipelineRecord[] = [];
  for (const id of [...ids].reverse()) {
    const parsed = parseIndexId(id);
    if (!parsed) {
      continue;
    }
    const record = await getPipeline(
      kv,
      parsed.fullName,
      parsed.prNumber,
      parsed.platform,
    );
    if (record) {
      out.push({
        ...record,
        platform: record.platform ?? parsed.platform,
      });
    }
    if (out.length >= limit) {
      break;
    }
  }
  return out;
}

/**
 * Reminder for chat / GitHub wakes.
 * Silent default = exact 3 (Codex, Grok, Claude). Explicit user policy wins.
 */
export const REVIEWER_SELECTION_PROMPT = `Policy revisioni (GitHub+Bitbucket+Git): se l'utente non dice nulla, usa il default exact 3 (Grok, Claude Opus, Codex). Range su istruzione: 0–5. Rabbit Code e Codacy solo come extra se attivati (passali in reviewers). Se dice nessuna / esattamente N / massimo N (e quali motori), rispettalo senza eccezioni. Regola 16: scope default = solo bug/sicurezza/funzionamento; reviewFocus=internal_coherence SOLO se l'umano chiede esplicitamente la coerenza interna. Merge: MAI senza Approve umano, qualsiasi origine PR/branch. Chiama mark_pr_ready di conseguenza.`;
