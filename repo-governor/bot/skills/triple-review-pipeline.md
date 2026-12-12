# Triple-review pipeline

## Who the three engines are

| Order | Subagent | Engine | Model |
| --- | --- | --- | --- |
| 1 | `reviewer-codex` | Codex (OpenAI) | `gpt-5.4` |
| 2 | `reviewer-grok` | Grok (xAI) | `grok-4.7` |
| 3 | `reviewer-claude` | Claude Opus | `claude-4.5-opus` |

Slot 3 alternate (only if Claude coded the PR): `reviewer-composer` /
`composer-2.5`. A fourth engine (e.g. “Rabbit Code”) is out of scope while
the pipeline requires exactly three.

### Why Opus (not Sonnet) on slot 3

Documented choice: Opus gives deeper PR analysis (design/contracts/edge
cases) at higher cost and latency. Sonnet is faster/cheaper. For a
before-human merge gate, prefer depth. Sonnet remains configurable by
changing `REVIEWER_CLAUDE.modelId` and the subagent `model.id` to
`claude-4.5-sonnet`.

## Steps

1. `mark_pr_ready` with `codingAgent` set.
2. `task` → each rostered reviewer → `record_ai_review`.
3. All approve → human merge Approve via `execute_repo_mutation`.
