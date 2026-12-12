/**
 * Ten permanent default governance rules — active on EVERY governed surface:
 * GitHub, Bitbucket Cloud, and local Git. The user may override or suspend
 * them turn-by-turn via explicit chat; until then these defaults always apply.
 */

export const GOVERNANCE_PLATFORMS = ["github", "bitbucket", "git"] as const;
export type GovernancePlatform = (typeof GOVERNANCE_PLATFORMS)[number];

export const GOVERNANCE_DEFAULT_RULES = {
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
      "Default exact 3: Grok, Claude Opus, Codex. Range 0–5. Rabbit/Codacy only when opted in.",
  },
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
    note:
      "No merge anywhere without explicit human Approve — coding agents AND external/human collaborators.",
  },
  multiPlatform: {
    id: "rule-3-multi-platform",
    number: 3,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    platforms: GOVERNANCE_PLATFORMS,
    note:
      "All ten rules apply on GitHub, Bitbucket, and local Git unless the user scopes or suspends them.",
  },
  branchProtection: {
    id: "rule-4-branch-protection",
    number: 4,
    absolute: true,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    protectedBranches: ["main", "master"] as const,
    note:
      "main and master are protected by default. Changes only via Propose → Approve (or explicit override).",
  },
  noPlaintextSecrets: {
    id: "rule-5-no-plaintext-secrets",
    number: 5,
    absolute: true,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    note:
      "Never commit/propose plaintext API keys, tokens, passwords, or private keys.",
  },
  governanceLog: {
    id: "rule-6-governance-log",
    number: 6,
    absolute: true,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    writeTool: "record_governance_action",
    readTool: "list_governance_log",
    note: "Every governance action is persisted and listable for the human.",
  },
  /** Rule 7 — Auto-sync feature branches with main/master. */
  branchAutoSync: {
    id: "rule-7-branch-auto-sync",
    number: 7,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    baseBranches: ["main", "master"] as const,
    checkTool: "check_branch_sync",
    syncKind: "sync_branch_with_base",
    note:
      "Feature branches must not fall behind main/master. Detect with check_branch_sync; sync only via propose → Approve (never silent rewrite without Approve).",
  },
  /** Rule 8 — Proactive human notifications. */
  proactiveAlerts: {
    id: "rule-8-proactive-alerts",
    number: 8,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    scanTool: "scan_governance_alerts",
    triggers: [
      "stale_pr",
      "permission_change",
      "anomaly",
      "pipeline_blocked",
      "secret_blocked",
    ] as const,
    note:
      "Notify the human proactively when a PR is stuck, a permission changes, or an anomaly appears — do not wait to be asked. Use scan_governance_alerts and speak/report findings.",
  },
  /** Rule 9 — Periodic readable health snapshot per repo. */
  healthSnapshot: {
    id: "rule-9-health-snapshot",
    number: 9,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    tool: "get_repo_health_snapshot",
    listTool: "list_health_snapshots",
    note:
      "Keep a periodic health snapshot per repo (open PRs, sync debt, protection, alerts) readable in chat.",
  },
  /** Rule 10 — Block force-push on protected branches; protect release tags. */
  forcePushAndTagProtection: {
    id: "rule-10-force-push-and-tags",
    number: 10,
    absolute: true,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    blockForcePushOn: ["main", "master"] as const,
    protectReleaseTags: true,
    tagPatterns: ["v*", "release-*"] as const,
    mutationKind: "set_tag_protection",
    note:
      "Force-push is forbidden on protected branches. Release tags must not be deleted or rewritten without explicit human Approve + override.",
  },
} as const;

/** Injected into channel wakes and standing agent context. */
export const GOVERNANCE_DEFAULTS_PROMPT = [
  "DIECI REGOLE DEFAULT FISSE (GitHub + Bitbucket + Git locale; modificabili/sospendibili di volta in volta dall'umano):",
  "1) Revisioni AI 0–5; silenzioso → exact 3: Grok, Claude Opus, Codex.",
  "2) Nessun merge senza Approve umano — qualsiasi origine (agenti e collaboratori/esterni).",
  "3) Copertura multipiattaforma.",
  "4) Branch protection su main e master.",
  "5) Niente secret in chiaro.",
  "6) Log governance salvato e leggibile.",
  "7) Auto-sync: i branch non restano indietro rispetto a main/master (check_branch_sync; sync solo con Approve).",
  "8) Notifiche proattive: PR ferme, cambi permesso, anomalie — avvisa l'umano senza che chieda (scan_governance_alerts).",
  "9) Snapshot di salute periodico per ogni repo, leggibile in chat (get_repo_health_snapshot).",
  "10) Blocco force-push sui branch protetti; tag di release non si cancellano né si riscrivono (set_tag_protection).",
  "Se l'utente cambia o disattiva una regola in questo turno, obbedisci; altrimenti tieni questi dieci default.",
].join(" ");
