# Choose reviewers (chat)

Use whenever a PR is ready or the user talks about AI reviews.

## Chat behavior

1. If the user **did not** mention reviews → apply silent default
   **exact 3: Grok, Claude Opus, Codex** and say so in one line.
2. If they set **none / exact N / max N** (and which engines) → obey
   without exceptions; never exceed max.
3. Call `list_available_reviewers` when clarifying options.
4. Call `mark_pr_ready` only with that policy.
5. **Rule 16:** unless they explicitly ask for coherence / coerenza
   interna, omit `reviewFocus` (default = bugs/security/functioning only).
   Tell each reviewer subagent not to rewrite style or impose architecture.

Do not quietly upgrade to Rabbit Code or Codacy. Do not drop the default
three unless the user changed the policy.

See also: skill `review-scope`.
