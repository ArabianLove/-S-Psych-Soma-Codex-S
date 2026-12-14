import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ACTIVE_RULES_CATALOG,
  GOVERNANCE_DEFAULT_RULES,
  GOVERNANCE_PLATFORMS,
  formatActiveRulesForChat,
} from "../bot/lib/governance-defaults.js";

test("exactly sixteen active rules in catalog", () => {
  assert.equal(ACTIVE_RULES_CATALOG.length, 16);
  const numbers = ACTIVE_RULES_CATALOG.map((r) => r.number);
  assert.deepEqual(numbers, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
});

test("GOVERNANCE_DEFAULT_RULES has sixteen rule ids", () => {
  const ids = Object.values(GOVERNANCE_DEFAULT_RULES).map((r) => r.id);
  assert.equal(ids.length, 16);
  assert.ok(ids.includes("rule-16-default-review-scope"));
});

test("every rule applies to github, bitbucket, and git", () => {
  for (const rule of Object.values(GOVERNANCE_DEFAULT_RULES)) {
    assert.deepEqual([...rule.appliesToPlatforms], [...GOVERNANCE_PLATFORMS]);
  }
});

test("chat list includes all sixteen names", () => {
  const chat = formatActiveRulesForChat();
  assert.match(chat, /Regole fisse attive ora \(16\)/);
  for (const r of ACTIVE_RULES_CATALOG) {
    assert.ok(chat.includes(r.name), `missing ${r.name}`);
  }
});

test("rule 16 names the five engines and coherence opt-in", () => {
  const r16 = GOVERNANCE_DEFAULT_RULES.defaultReviewScope;
  assert.equal(r16.number, 16);
  assert.ok(r16.appliesToReviewers.includes("codex"));
  assert.ok(r16.appliesToReviewers.includes("rabbit"));
  assert.equal(r16.defaultFocus, "bugs_security_function");
  assert.equal(r16.coherenceFocus, "internal_coherence");
});
