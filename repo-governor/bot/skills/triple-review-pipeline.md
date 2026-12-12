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

## Platforms (same default rules everywhere)

| Platform | `platform` arg | Notes |
| --- | --- | --- |
| GitHub | `github` (default) | Full PR + issue + collaborator mutations; merge only after Approve |
| Bitbucket | `bitbucket` | PR open/close/merge + delete_branch; same AI roster + human gate |
| Local Git | `git` | `local_git_merge` / `local_git_push` behind Approve (no silent merge) |

Standing defaults: `get_governance_defaults`. Always pass the same
`platform` to pipeline/mutation tools. Merge gate applies to **every**
author (agents and human collaborators).

## Steps

1. Apply silent default **or** explicit policy.
2. `mark_pr_ready` with that policy + `platform`.
3. `task` each rostered reviewer → `record_ai_review` (skip if none).
4. All approve (or none) → human merge via Approve on `execute_repo_mutation`
   (`propose_repo_mutation` with matching `platform`).
