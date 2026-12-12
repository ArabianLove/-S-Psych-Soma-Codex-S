/**
 * Six permanent default governance rules — active on EVERY governed surface:
 * GitHub, Bitbucket Cloud, and local Git. The user may override or suspend
 * them turn-by-turn via explicit chat; until then these defaults always apply.
 */

export const GOVERNANCE_PLATFORMS = ["github", "bitbucket", "git"] as const;
export type GovernancePlatform = (typeof GOVERNANCE_PLATFORMS)[number];

export const GOVERNANCE_DEFAULT_RULES = {
  /** Rule 1 — AI review roster (0–5). */
  reviews: {
    id: "rule-1-ai-reviews",
    number: 1,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    rangeMin: 0,
    rangeMax: 5,
    silentDefaultMode: "exact" as const,
    silentDefaultLimit: 3,
    silentDefaultChoices: ["grok", "claude", "codex"] as const,
    optionalExtras: ["rabbit", "codacy"] as const,
    claudeDefaultTier: "opus" as const,
    note:
      "Default exact 3: Grok, Claude Opus, Codex. Range 0–5. Rabbit/Codacy only when opted in. Overridable per turn.",
  },
  /** Rule 2 — Absolute human merge Approve (any author). */
  humanMergeGate: {
    id: "rule-2-human-merge-approve",
    number: 2,
    absolute: true,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    appliesToAuthors: [
      "coding_agents",
      "human_collaborators",
      "external_contributors",
      "any_pr_or_branch_origin",
    ] as const,
    github: "merge_pull_request via propose → Approve → execute",
    bitbucket: "merge_pull_request via propose → Approve → execute",
    git: "local_git_merge / local_git_push via propose → Approve → execute",
    note:
      "No merge anywhere without explicit human Approve — coding agents AND external/human collaborators. Author of the PR/branch is irrelevant.",
  },
  /** Rule 3 — Multi-platform coverage (no surface left out by default). */
  multiPlatform: {
    id: "rule-3-multi-platform",
    number: 3,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    platforms: GOVERNANCE_PLATFORMS,
    note:
      "All six rules apply on GitHub, Bitbucket, and local Git unless the user explicitly scopes or suspends them for a turn.",
  },
  /** Rule 4 — Branch protection on main and master. */
  branchProtection: {
    id: "rule-4-branch-protection",
    number: 4,
    absolute: true,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    protectedBranches: ["main", "master"] as const,
    github: "set_branch_protection behind Approve; default require PR + no force push",
    bitbucket: "same policy; use branch restrictions when API available",
    git: "never force-push or direct-merge to main/master without Approve",
    note:
      "main and master are protected by default on every governed repo. Changes only via Propose → Approve (or explicit user override).",
  },
  /** Rule 5 — Absolute ban on committing plaintext secrets. */
  noPlaintextSecrets: {
    id: "rule-5-no-plaintext-secrets",
    number: 5,
    absolute: true,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    note:
      "Never commit, push, or propose content that embeds API keys, tokens, private keys, or passwords in clear text. Use env/secret stores. Governor refuses mutations that look like secret leaks.",
  },
  /** Rule 6 — Human-readable governance action log. */
  governanceLog: {
    id: "rule-6-governance-log",
    number: 6,
    absolute: true,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    writeTool: "record_governance_action",
    readTool: "list_governance_log",
    note:
      "Every governance action is persisted and listable for the human. No silent writes without a log entry when the governor mutates or decides.",
  },
} as const;

/** Injected into channel wakes and standing agent context. */
export const GOVERNANCE_DEFAULTS_PROMPT = [
  "SEI REGOLE DEFAULT FISSE (attive su GitHub + Bitbucket + Git locale; l'utente può modificarle o sospenderle di volta in volta):",
  "1) Revisioni AI 0–5; silenzioso → exact 3: Grok, Claude Opus, Codex. Rabbit/Codacy solo se richiesti.",
  "2) DIVIETO ASSOLUTO di merge senza Approve umano. Vale per OGNI origine: codificatori automatici E collaboratori/esterni umani. Nessun merge/push di merge senza Approve.",
  "3) Copertura multipiattaforma: le regole valgono su GitHub, Bitbucket e Git locale.",
  "4) Branch protection su main e master (niente force-push / merge diretto senza Approve).",
  "5) Divieto assoluto di committare secret in chiaro (key/token/password).",
  "6) Ogni azione di governance va nel log salvato e leggibile (`record_governance_action` / `list_governance_log`).",
  "Se l'utente cambia o disattiva una regola in questo turno, obbedisci; altrimenti tieni questi sei default.",
].join(" ");
