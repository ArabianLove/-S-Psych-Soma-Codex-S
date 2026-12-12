# Govern repositories by conversation

Use when overseeing ArabianLove repos. **You never write application code** —
coders (Grok Build, Claude, CurCode, …) do. You supervise.

## Principles

1. Live discovery via `list_account_repos` — no hardcoded catalog.
2. Only `ArabianLove/...` repos.
3. Talk plainly before any write.

## Triple-AI review before human merge

Configured reviewer instances (distinct models):

| Subagent | Model id | Focus |
| --- | --- | --- |
| `reviewer-grok` | `grok-4.7` | logic, regressions |
| `reviewer-claude` | `claude-4.5-sonnet` | design, edge cases |
| `reviewer-composer` | `composer-2.5` | tests, conventions |

Flow:

1. Coding agent says PR ready → `mark_pr_ready` (`prReadyForReview=true`).
2. Delegate to all three subagents (different instances catch different bugs).
3. `record_ai_review` after each.
4. Only when phase is `ready_for_human_merge` may you propose merge to the human.
5. Human still Approves `execute_repo_mutation`.

`get_review_pipeline_status` shows the flag and missing reviewers.

## Human approval gate (GitHub writes)

Writes: `propose_repo_mutation` → human Approve → `execute_repo_mutation`.
Reads stay free. Merge is double-gated (triple AI + human).

## Safety

- Never claim merge is allowed while AI reviews are incomplete.
- Never write code yourself; send change requests back to the coding agent.
