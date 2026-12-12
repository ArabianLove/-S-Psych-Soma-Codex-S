/**
 * Fifteen permanent default governance rules — active on EVERY governed
 * surface: GitHub, Bitbucket Cloud, and local Git. The user may override or
 * suspend them turn-by-turn via explicit chat; until then these always apply.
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
      "All fifteen rules apply on GitHub, Bitbucket, and local Git unless the user scopes or suspends them.",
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
  /** Rule 11 — Automatic access-token rotation (90-day default TTL). */
  tokenRotation: {
    id: "rule-11-token-rotation",
    number: 11,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    ttlDaysDefault: 90,
    tool: "rotate_access_tokens",
    note:
      "Access tokens default to 90-day expiry. The governor renews/extends the ledger and refreshes when possible (e.g. gh auth refresh) without waiting for the human; never pastes secrets in chat.",
  },
  /** Rule 12 — Lockout after repeated failed access (anti brute-force). */
  accessLockout: {
    id: "rule-12-access-lockout",
    number: 12,
    absolute: true,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    maxFailures: 5,
    windowMinutes: 15,
    lockoutMinutes: 30,
    tool: "record_access_attempt",
    note:
      "Repeated failed access attempts lock the principal temporarily to stop password/token brute force.",
  },
  /** Rule 13 — Mandatory 2FA for human and repo accessors. */
  mandatory2fa: {
    id: "rule-13-mandatory-2fa",
    number: 13,
    absolute: true,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    tool: "check_2fa_compliance",
    note:
      "Two-factor authentication is mandatory for the human owner and anyone with repo access. Flag gaps via check_2fa_compliance.",
  },
  /** Rule 14 — Audit every access attempt; alert on suspicious ones. */
  accessAudit: {
    id: "rule-14-access-audit",
    number: 14,
    absolute: true,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    writeTool: "record_access_attempt",
    readTool: "list_access_audit",
    note:
      "Log every successful and failed access attempt. Immediately alert the human on suspicious patterns.",
  },
  /** Rule 15 — Harden the governor host (updates + minimal ports). */
  hostHardening: {
    id: "rule-15-host-hardening",
    number: 15,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    tool: "check_host_hardening",
    note:
      "Governor host should run automatic OS security updates and keep only necessary ports open. check_host_hardening reports gaps.",
  },
} as const;

/** Injected into channel wakes and standing agent context. */
export const GOVERNANCE_DEFAULTS_PROMPT = [
  "QUINDICI REGOLE DEFAULT FISSE (GitHub + Bitbucket + Git locale; modificabili/sospendibili di volta in volta dall'umano):",
  "1–10) revisioni, merge-Approve, multipiattaforma, branch protection, no secret, log, auto-sync, alert proattivi, health snapshot, no force-push/tag release.",
  "11) Rotazione automatica token di accesso (TTL default 90 giorni) — rotate_access_tokens senza attendere l'umano.",
  "12) Lockout dopo tentativi falliti ripetuti (anti brute-force) — record_access_attempt.",
  "13) 2FA obbligatoria per l'umano e chi ha accesso ai repo — check_2fa_compliance.",
  "14) Audit di ogni tentativo di accesso (ok/fail) + allarme immediato se sospetto — list_access_audit.",
  "15) Hardening macchina del governatore: aggiornamenti automatici e porte minime — check_host_hardening.",
  "Se l'utente cambia o disattiva una regola in questo turno, obbedisci; altrimenti tieni questi quindici default.",
].join(" ");
