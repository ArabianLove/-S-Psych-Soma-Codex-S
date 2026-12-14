/**
 * Sixteen permanent default governance rules — active on EVERY governed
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
      "All sixteen rules apply on GitHub, Bitbucket, and local Git unless the user scopes or suspends them.",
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
  /**
   * Rule 16 — Default AI review scope (all five engines + Composer swap).
   * Bugs / security / overall functioning only. Style rewrite, architecture
   * opinions, and over-interpretation are out of scope. Internal coherence
   * is a separate manual review the human enables explicitly.
   */
  defaultReviewScope: {
    id: "rule-16-default-review-scope",
    number: 16,
    absolute: true,
    appliesToPlatforms: GOVERNANCE_PLATFORMS,
    appliesToReviewers: [
      "codex",
      "grok",
      "claude",
      "rabbit",
      "codacy",
      "composer",
    ] as const,
    defaultFocus: "bugs_security_function" as const,
    coherenceFocus: "internal_coherence" as const,
    skill: "review-scope",
    markPrReadyField: "reviewFocus",
    note:
      "Default AI reviews (Codex/Grok/Claude/Rabbit/Codacy) only: bugs, security, overall functioning. No style rewrites, no architectural impositions, no over-interpretation. Internal coherence is a separate manual review — only when the human explicitly enables it (reviewFocus=internal_coherence).",
  },
} as const;

/**
 * Human-facing catalog: number, short name, one-line description.
 * Used when the human asks "quali regole hai" or before applying an instruction.
 */
export const ACTIVE_RULES_CATALOG: ReadonlyArray<{
  number: number;
  id: string;
  name: string;
  shortDescription: string;
}> = [
  {
    number: 1,
    id: "rule-1-ai-reviews",
    name: "Revisioni AI",
    shortDescription:
      "Da 0 a 5 istanze; se non dici nulla → exact 3: Grok, Claude Opus, Codex (Rabbit/Codacy solo se chiesti).",
  },
  {
    number: 2,
    id: "rule-2-human-merge-approve",
    name: "Merge solo con Approve umano",
    shortDescription:
      "Nessun merge senza il tuo Approve, per qualsiasi origine della PR (agenti e collaboratori/esterni).",
  },
  {
    number: 3,
    id: "rule-3-multi-platform",
    name: "Copertura multipiattaforma",
    shortDescription:
      "Le regole valgono su GitHub, Bitbucket e Git locale, senza esclusioni di default.",
  },
  {
    number: 4,
    id: "rule-4-branch-protection",
    name: "Branch protection main/master",
    shortDescription:
      "main e master sono protetti; niente merge diretto senza Approve.",
  },
  {
    number: 5,
    id: "rule-5-no-plaintext-secrets",
    name: "Niente secret in chiaro",
    shortDescription:
      "Vietato committare o proporre API key, token, password o chiavi private in chiaro.",
  },
  {
    number: 6,
    id: "rule-6-governance-log",
    name: "Log governance",
    shortDescription:
      "Ogni azione di governance è salvata e leggibile (list_governance_log).",
  },
  {
    number: 7,
    id: "rule-7-branch-auto-sync",
    name: "Auto-sync dei branch",
    shortDescription:
      "I branch non restano indietro rispetto a main/master (sync solo con Approve).",
  },
  {
    number: 8,
    id: "rule-8-proactive-alerts",
    name: "Notifiche proattive",
    shortDescription:
      "Ti avvisa da solo se una PR è ferma, cambia un permesso o c’è un’anomalia.",
  },
  {
    number: 9,
    id: "rule-9-health-snapshot",
    name: "Snapshot di salute",
    shortDescription:
      "Snapshot periodico per ogni repo, leggibile in chat.",
  },
  {
    number: 10,
    id: "rule-10-force-push-and-tags",
    name: "No force-push e tag release",
    shortDescription:
      "Force-push vietato sui protetti; i tag di release non si cancellano né si riscrivono.",
  },
  {
    number: 11,
    id: "rule-11-token-rotation",
    name: "Rotazione token (90 giorni)",
    shortDescription:
      "Token di accesso con scadenza default 90 giorni, rinnovati dal governatore senza aspettarti.",
  },
  {
    number: 12,
    id: "rule-12-access-lockout",
    name: "Lockout anti brute-force",
    shortDescription:
      "Dopo tentativi falliti ripetuti l’accesso si blocca temporaneamente.",
  },
  {
    number: 13,
    id: "rule-13-mandatory-2fa",
    name: "2FA obbligatoria",
    shortDescription:
      "Autenticazione a due fattori obbligatoria per te e per chi ha accesso ai repo.",
  },
  {
    number: 14,
    id: "rule-14-access-audit",
    name: "Audit accessi",
    shortDescription:
      "Ogni tentativo di accesso (ok o fail) è registrato; allarme immediato se sospetto.",
  },
  {
    number: 15,
    id: "rule-15-host-hardening",
    name: "Hardening macchina",
    shortDescription:
      "Aggiornamenti automatici del sistema e porte aperte solo se necessarie.",
  },
  {
    number: 16,
    id: "rule-16-default-review-scope",
    name: "Scope revisione AI (default)",
    shortDescription:
      "I cinque revisori di default: solo bug, sicurezza e funzionamento. Niente stile/architettura/sovrainterpretazione. Coerenza interna = revisione separata, solo se la chiedi tu.",
  },
] as const;

/** Chat-ready numbered list (Italian). */
export function formatActiveRulesForChat(): string {
  const lines = ACTIVE_RULES_CATALOG.map(
    (r) => `${r.number}. ${r.name} — ${r.shortDescription}`,
  );
  return [
    `Regole fisse attive ora (${ACTIVE_RULES_CATALOG.length}), su GitHub + Bitbucket + Git locale (modificabili da te di volta in volta):`,
    ...lines,
  ].join("\n");
}

/** Injected into channel wakes and standing agent context. */
export const GOVERNANCE_DEFAULTS_PROMPT = [
  "SEDICI REGOLE DEFAULT FISSE (GitHub + Bitbucket + Git locale; modificabili/sospendibili di volta in volta dall'umano).",
  "Se l'umano chiede «quali regole hai» / elenco regole / cosa è attivo: chiama get_governance_defaults (o list_active_rules) e mostra in chat name + descrizione breve di TUTTE le regole attive — non riassumere a memoria.",
  "Prima di applicare un'istruzione di governance (merge, sync, protection, sicurezza, policy): fai un riepilogo proattivo breve delle regole rilevanti (o l'elenco completo se chiede conferma), poi procedi.",
  "Catalogo: get_governance_defaults → field chatList / rulesCatalog.",
  "Regola 16: le revisioni AI di default (Codex/Grok/Claude/Rabbit/Codacy) restano su bug + sicurezza + funzionamento complessivo. Niente riscrittura di stile, niente visione architettonica del revisore, niente sovrainterpretazione. La coerenza interna è una revisione separata e manuale: attivala solo se l'umano lo chiede esplicitamente (reviewFocus=internal_coherence su mark_pr_ready; skill review-scope).",
  "Se l'utente cambia o disattiva una regola in questo turno, obbedisci; altrimenti tieni questi sedici default.",
].join(" ");
