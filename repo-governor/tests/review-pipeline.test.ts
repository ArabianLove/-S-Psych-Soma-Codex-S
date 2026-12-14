import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_REVIEW_CHOICES,
  DEFAULT_REVIEW_FOCUS,
  REVIEWER_CLAUDE,
  REVIEWER_CODACY,
  REVIEWER_CODEX,
  REVIEWER_COMPOSER_ALT,
  REVIEWER_GROK,
  REVIEWER_RABBIT,
  enforceReviewPolicy,
  listAvailableReviewers,
  normalizeReviewFocus,
  normalizeReviewLimit,
  refreshReviewerConfigs,
  resolveReviewers,
} from "../bot/lib/review-pipeline.js";

test("silent default roster is grok, claude, codex", () => {
  assert.deepEqual([...DEFAULT_REVIEW_CHOICES], ["grok", "claude", "codex"]);
});

test("pool has five engines with distinct model ids", () => {
  const pool = listAvailableReviewers();
  assert.equal(pool.length, 5);
  const models = new Set(pool.map((p) => p.modelId));
  assert.equal(models.size, 5);
});

test("rule 16 focus defaults and validates", () => {
  const unset = normalizeReviewFocus(undefined);
  assert.equal(unset.ok, true);
  if (unset.ok) assert.equal(unset.focus, DEFAULT_REVIEW_FOCUS);
  const def = normalizeReviewFocus("default");
  assert.equal(def.ok, true);
  if (def.ok) assert.equal(def.focus, "default");
  const coh = normalizeReviewFocus("internal_coherence");
  assert.equal(coh.ok, true);
  if (coh.ok) assert.equal(coh.focus, "internal_coherence");
  assert.equal(normalizeReviewFocus("style").ok, false);
});

test("enforce exact/max/none policies", () => {
  assert.equal(enforceReviewPolicy({ mode: "none", limit: 0 }, []).ok, true);
  assert.equal(enforceReviewPolicy({ mode: "none", limit: 0 }, ["grok"]).ok, false);
  assert.equal(
    enforceReviewPolicy({ mode: "exact", limit: 3 }, ["grok", "claude", "codex"]).ok,
    true,
  );
  assert.equal(
    enforceReviewPolicy({ mode: "exact", limit: 3 }, ["grok", "claude"]).ok,
    false,
  );
  assert.equal(
    enforceReviewPolicy({ mode: "max", limit: 2 }, ["grok", "claude"]).ok,
    true,
  );
  assert.equal(
    enforceReviewPolicy({ mode: "max", limit: 1 }, ["grok", "claude"]).ok,
    false,
  );
});

test("normalizeReviewLimit maps exact 0 to none", () => {
  const r = normalizeReviewLimit({ mode: "exact", limit: 0 });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.policy.mode, "none");
  }
});

test("claude coder swaps to composer with distinct model", () => {
  const reviewers = resolveReviewers("Claude Sonnet coding agent", [
    "grok",
    "claude",
    "codex",
  ]);
  assert.equal(reviewers.length, 3);
  assert.ok(reviewers.some((r) => r.id === "reviewer-composer"));
  assert.ok(!reviewers.some((r) => r.id === "reviewer-claude"));
  assert.equal(REVIEWER_COMPOSER_ALT.modelId, "composer-2.5");
});

test("default reviewer focus strings stay within Rule 16", () => {
  for (const r of [
    REVIEWER_CODEX,
    REVIEWER_GROK,
    REVIEWER_CLAUDE,
    REVIEWER_COMPOSER_ALT,
    REVIEWER_RABBIT,
    REVIEWER_CODACY,
  ]) {
    assert.match(r.focus, /Rule 16/);
    assert.match(r.focus, /bugs|security|function/i);
  }
});

test("refreshReviewerConfigs replaces stale focus strings", () => {
  const stale = [
    {
      ...REVIEWER_COMPOSER_ALT,
      focus: "style, missing tests, repo conventions — used when Claude coded the PR",
    },
  ];
  const refreshed = refreshReviewerConfigs(stale);
  assert.equal(refreshed[0]?.focus, REVIEWER_COMPOSER_ALT.focus);
  assert.match(refreshed[0]?.focus ?? "", /Rule 16/);
});
