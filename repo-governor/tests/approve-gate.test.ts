import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { assertNoPlaintextSecrets } from "../bot/lib/secret-guard.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const bot = join(root, "bot");

test("execute_repo_mutation requires needsApproval", () => {
  const src = readFileSync(join(bot, "tools/execute_repo_mutation.ts"), "utf8");
  assert.match(src, /needsApproval:\s*true/);
  assert.match(src, /assertReadyForHumanMerge/);
  assert.match(src, /assertNoPlaintextSecrets/);
});

test("mutation runners are only imported by execute_repo_mutation", () => {
  const toolsDir = join(bot, "tools");
  const libDir = join(bot, "lib");
  const offenders: string[] = [];
  for (const dir of [toolsDir, libDir]) {
    for (const name of readdirSync(dir)) {
      if (!name.endsWith(".ts")) continue;
      if (
        name === "execute_repo_mutation.ts" ||
        name.startsWith("run-") ||
        name === "run-mutation.ts" ||
        name === "run-bitbucket-mutation.ts" ||
        name === "run-local-git-mutation.ts"
      ) {
        continue;
      }
      const text = readFileSync(join(dir, name), "utf8");
      if (
        text.includes("run-mutation.js") ||
        text.includes("run-bitbucket-mutation.js") ||
        text.includes("run-local-git-mutation.js")
      ) {
        offenders.push(`${dir.split("/").pop()}/${name}`);
      }
    }
  }
  assert.deepEqual(offenders, []);
});

test("secret guard blocks github pats and allows clean text", () => {
  const bad = assertNoPlaintextSecrets([
    "token = 'ghp_abcdefghijklmnopqrstuvwxyz0123456789'",
  ]);
  assert.equal(bad.ok, false);
  const good = assertNoPlaintextSecrets(["merge ready after approve"]);
  assert.equal(good.ok, true);
});

test("all five reviewer subagents exist with model ids", () => {
  const expected: Record<string, string> = {
    "reviewer-codex": "gpt-5.4",
    "reviewer-grok": "grok-4.7",
    "reviewer-claude": "claude-4.5-opus",
    "reviewer-rabbit": "gemini-3.1-pro",
    "reviewer-codacy": "gpt-5.4-mini",
    "reviewer-composer": "composer-2.5",
  };
  for (const [id, model] of Object.entries(expected)) {
    const agent = readFileSync(join(bot, "subagents", id, "agent.ts"), "utf8");
    const instructions = readFileSync(
      join(bot, "subagents", id, "instructions.md"),
      "utf8",
    );
    assert.match(agent, new RegExp(`id:\\s*"${model}"`));
    assert.match(instructions, /Rule 16/);
  }
});

test("review-scope skill documents default vs coherence", () => {
  const skill = readFileSync(join(bot, "skills/review-scope.md"), "utf8");
  assert.match(skill, /bugs/i);
  assert.match(skill, /security/i);
  assert.match(skill, /internal_coherence/);
  assert.match(skill, /Codex/);
});
