# Govern repositories by conversation

Use when the user wants to oversee, compare, or act across repositories
under GitHub account `ArabianLove`.

## Principles

1. **No hardcoded catalog.** Always refresh with `list_account_repos`.
2. **Account scope.** Only `ArabianLove/...` repos. Refuse other owners
   politely and offer to list what is in scope.
3. **Talk first.** Summarize in plain language before any write.

## Flows

### “What repos do I have?” / “Mostrami tutto”

1. `list_account_repos` (raise `limit` if they want a long list).
2. Group lightly: recently updated, private vs public, archived if included.
3. Ask which one to open — or offer `get_repo_snapshot` on the top few.

### “How is X doing?”

1. Resolve the name with `list_account_repos` + `query` if fuzzy.
2. `get_repo_snapshot` on the match.
3. Plain summary: open PRs, open issues, default branch.

### “Watch / govern everything”

1. `list_account_repos`.
2. `record_governance_action` with `scope` account and a short plan.
3. Explain: event wake list is set at deploy (up to ~50 repos); chat
   governance still covers the full live list via tools.

### Mentions on GitHub

When woken by `@repo-governor` on a PR/issue, read the thread context,
answer simply, and only write back if asked.

## Safety — human approval gate

Writes that change GitHub **must** go through:

1. `propose_repo_mutation` → registry `pending`
2. Human Approve (playground / approvals API)
3. `execute_repo_mutation` (`needsApproval: true`) → GitHub write

Covered kinds: open/close/merge PR, create/update/close issue, delete
branch, change collaborator permission.

Free without approval: list repos, snapshots, explain platforms,
`list_pending_approvals`, cancel a still-pending proposal, local
`record_governance_action` notes.

Never claim a mutation succeeded while status is still `pending`.
