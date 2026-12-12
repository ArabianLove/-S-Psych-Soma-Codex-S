# Triple-review pipeline

Use when a coding agent marks a PR ready, or the user asks about AI review
status before human merge.

## Who the three instances are (fixed defaults)

1. **reviewer-grok** — model `grok-4.7`
2. **reviewer-claude** — model `claude-4.5-sonnet`
3. **reviewer-composer** — model `composer-2.5`

They are already chosen in `bot/lib/review-pipeline.ts` (`DEFAULT_REVIEWERS`)
and as subagents under `bot/subagents/`. Each must keep a **different**
`modelId`.

## Steps

1. `mark_pr_ready` — sets notification flag `prReadyForReview`.
2. `task` → `reviewer-grok`, then `record_ai_review`.
3. `task` → `reviewer-claude`, then `record_ai_review`.
4. `task` → `reviewer-composer`, then `record_ai_review`.
5. If all approve → tell the human the PR is ready for **their** merge Approve.
6. If any `request_changes` → stop; ask the coding agent to fix; re-mark ready.

## Do not

- Skip a reviewer.
- Send the PR to the human before phase `ready_for_human_merge`.
- Write the fix yourself (governor only).
