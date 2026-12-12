/**
 * Permanent default governance rules — active on EVERY governed surface:
 * GitHub, Bitbucket Cloud, and local Git. The user may override or suspend
 * them turn-by-turn via explicit chat; until then these defaults always apply.
 */

export const GOVERNANCE_PLATFORMS = ["github", "bitbucket", "git"] as const;
export type GovernancePlatform = (typeof GOVERNANCE_PLATFORMS)[number];

export const GOVERNANCE_DEFAULT_RULES = {
  /** Rule 1 — AI review roster (0–5). Same on every channel. */
  reviews: {
    id: "default-ai-reviews",
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    rangeMin: 0,
    rangeMax: 5,
    silentDefaultMode: "exact" as const,
    silentDefaultLimit: 3,
    silentDefaultChoices: ["grok", "claude", "codex"] as const,
    optionalExtras: ["rabbit", "codacy"] as const,
    claudeDefaultTier: "opus" as const,
    note:
      "Default exact 3: Grok, Claude Opus, Codex. Range 0–5. Rabbit Code and Codacy only when the user opts in. User may set none / exact N / max N each turn — on GitHub, Bitbucket, and local Git reviewable changes.",
  },
  /**
   * Rule 2 — Absolute human merge gate for every change origin.
   * Coding agents, human collaborators, external contributors — no exceptions.
   */
  humanMergeGate: {
    id: "default-human-merge-approve",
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
    git: "local_git_merge / local_git_push via propose → Approve → execute (no silent git merge)",
    note:
      "No merge anywhere without explicit human Approve in the governor session — GitHub PR, Bitbucket PR, or local Git branch merge/push — regardless of who authored the change.",
  },
  /**
   * Rule 3 — Collaborator / access changes require human Approve.
   * GitHub: implemented. Bitbucket: policy active, API not wired yet.
   * Local Git: no hosting collaborators; never invent access grants.
   */
  collaborators: {
    id: "default-collaborator-approve",
    absolute: true,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    github: "change_collaborator_permission behind Approve",
    bitbucket:
      "same policy; mutation not wired yet — refuse writes until implemented",
    git: "no remote collaborator API; do not grant host access from local clones",
    note:
      "Any collaborator add/update/remove or permission change needs explicit human Approve. Never grant access silently.",
  },
} as const;

/** Injected into channel wakes and standing agent context. */
export const GOVERNANCE_DEFAULTS_PROMPT = [
  "REGOLE DEFAULT FISSE (attive su TUTTE le piattaforme: GitHub, Bitbucket, Git locale; l'utente può modificarle o sospenderle di volta in volta):",
  "1) Revisioni AI 0–5; se l'utente non dice nulla → exact 3: Grok, Claude Opus, Codex. Rabbit Code e Codacy solo se richiesti. Vale su ogni canale.",
  "2) DIVIETO ASSOLUTO di merge senza Approve esplicito dell'utente. Vale ovunque (GitHub, Bitbucket, Git locale) e per OGNI origine: agenti codificatori, collaboratori umani, contributor esterni. Nessun merge/push di merge senza Approve.",
  "3) Cambi ai collaboratori / permessi: solo dopo Approve umano (GitHub cablato; Bitbucket stessa policy quando disponibile; Git locale: niente grant di accesso silenti).",
  "4) Se l'utente cambia o disattiva una regola in questo turno, obbedisci; altrimenti tieni questi default su tutti i repo.",
].join(" ");
