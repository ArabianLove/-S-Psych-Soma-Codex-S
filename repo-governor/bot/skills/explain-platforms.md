# Explain platforms (Git / GitHub / Bitbucket)

Use when the user asks what Git, GitHub, or “bucket” / Bitbucket are, or how
they differ. Stay conversational and very simple.

## Script (adapt, don't recite)

**Git** is the notebook on your machine. Every save-with-history is a
*commit*. Branches are parallel drafts of the same notebook.

**GitHub** is a website that stores those notebooks online so people can
collaborate: pull requests (proposed changes), issues (todo/bugs), and
Actions (automated checks).

**Bitbucket** (“bucket”) is another website that also stores Git notebooks —
same job as GitHub, different company (Atlassian). Some teams use GitHub,
some use Bitbucket, some use both.

## One picture

```
Your laptop  --Git-->  local history
                 \
                  +-- push/pull -->  GitHub   (online house A)
                  +-- push/pull -->  Bitbucket (online house B)
```

## Do

- Prefer analogies over jargon.
- If they mix the three words, gently untangle once, then move on to their
  real goal (list repos, check a PR, etc.).
- Offer a next step: “Vuoi che elenchi i tuoi repo su GitHub?”

## Formal review + merge gate (all platforms)

GitHub, Bitbucket, and local Git share the same standing defaults:
0–5 AI reviewers (silent default 3), absolute human Approve before any
merge (any author), collaborator changes behind Approve, Rule 16 default
scope (bugs/security/functioning only). Local Git uses
`local_git_merge` / `local_git_push` instead of hosted PR merge.

## Don't

- Don't dump a glossary.
- Don't imply Bitbucket and GitHub are the same product.
- Don't claim this agent is already connected to Bitbucket unless a tool
  call proves it (`list_bitbucket_repos` / autoload).
