# Review pipeline (variable)

## Pool

| Choice | Subagent | Engine | Model |
| --- | --- | --- | --- |
| `codex` | `reviewer-codex` | Codex (OpenAI) | `gpt-5.4` |
| `grok` | `reviewer-grok` | Grok (xAI) | `grok-4.7` |
| `claude` | `reviewer-claude` | Claude Opus | `claude-4.5-opus` |
| `rabbit` | `reviewer-rabbit` | Rabbit Code | `gemini-3.1-pro` |
| `codacy` | `reviewer-codacy` | Codacy | `gpt-5.4-mini` |

Claude selected + Claude coded the PR → that slot uses `reviewer-composer`
(`composer-2.5`). Sonnet instead of Opus: configure `REVIEWER_CLAUDE.modelId`.

## Policy (every turn)

| User says | Tool fields |
| --- | --- |
| Nothing about reviews | Omit review fields → **silent default exact 3** Grok+Claude+Codex |
| "nessuna revisione" | `reviewMode: "none"` |
| "esattamente N" + names | `reviewMode: "exact"`, `reviewLimit: N`, `reviewers: [...]` |
| "massimo N" + names | `reviewMode: "max"`, `reviewLimit: N`, `reviewers: [...]` (≤ N) |

Never exceed an explicit max. Never invent a different default than the three.

## Steps

1. Apply silent default **or** explicit policy.
2. `mark_pr_ready` with that policy.
3. `task` each rostered reviewer → `record_ai_review` (skip if none).
4. All approve (or none) → human merge via Approve on `execute_repo_mutation`.
