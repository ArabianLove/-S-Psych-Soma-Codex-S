# Review scope (Rule 16 — common to every reviewer)

Applies to **all five** review engines (Codex, Grok, Claude Opus/Sonnet,
Rabbit Code, Codacy) and to the Composer substitute slot, on **GitHub,
Bitbucket, and local Git**.

## Default review (always, unless the human opts into coherence)

Reviewers may report **only**:

1. **Bugs** — logic errors, regressions, broken paths, incomplete work that fails.
2. **Security** — secrets, injection, auth/authz gaps, unsafe defaults.
3. **Overall functioning** — does the change do what the PR claims? Critical
   missing tests that would leave a broken path uncaught.

## Forbidden on the default review

- Rewriting or nitpicking **style** / formatting / naming taste.
- Imposing the reviewer’s own **architectural vision**.
- **Over-interpreting** intent or inventing requirements not in the diff/PR.

## Internal coherence (separate, manual)

A review of **internal code coherence** (consistency of patterns,
structure across modules, stylistic alignment with the codebase) is a
**different** review. Run it **only** when the human explicitly asks
(e.g. “revisione coerenza”, “coherence review”, “allinea lo stile”).

When that happens:

1. Pass `reviewFocus: "internal_coherence"` to `mark_pr_ready`.
2. Tell each `task`’d reviewer that coherence mode is on for this turn.
3. Do **not** treat coherence findings as the silent default.

If `reviewFocus` is omitted → always **default** (bugs / security /
functioning).

## Parent agent checklist

- Before `task` → remind the subagent of Rule 16 (default scope).
- Never expand a default review into architecture/style rewrite.
- Rabbit / Codacy / Claude / Composer stay under the same scope gate.
