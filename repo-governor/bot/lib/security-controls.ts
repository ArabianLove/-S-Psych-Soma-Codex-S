/**
 * Default security measures (rules 11–15): token rotation, lockout,
 * 2FA policy, access audit, host hardening checks.
 * Never store or log raw secret values — only metadata and outcomes.
 */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";

type KvStore = {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
};

export const DEFAULT_TOKEN_TTL_DAYS = 90;
export const DEFAULT_LOCKOUT_MAX_FAILURES = 5;
export const DEFAULT_LOCKOUT_WINDOW_MS = 15 * 60_000;
export const DEFAULT_LOCKOUT_DURATION_MS = 30 * 60_000;

export type TokenLedgerEntry = {
  id: string;
  platform: "github" | "bitbucket" | "git" | "cursor";
  label: string;
  issuedAt: string;
  expiresAt: string;
  lastRotatedAt: string | null;
  status: "ok" | "due" | "expired" | "rotated";
  note: string | null;
};

export type AccessAttempt = {
  id: string;
  at: string;
  platform: "github" | "bitbucket" | "git" | "governor" | "all";
  principal: string;
  success: boolean;
  reason: string;
  suspicious: boolean;
  source: string | null;
};

function tokenIndexKey(): string {
  return "security:token-ledger:index";
}
function tokenKey(id: string): string {
  return `security:token-ledger:${id}`;
}
function lockoutKey(principal: string): string {
  const h = createHash("sha256").update(principal.toLowerCase()).digest("hex").slice(0, 16);
  return `security:lockout:${h}`;
}
function accessIndexKey(): string {
  return "security:access-audit:index";
}
function accessKey(id: string): string {
  return `security:access-audit:${id}`;
}

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function daysFromNow(days: number, from = new Date()): string {
  return new Date(from.getTime() + days * 86_400_000).toISOString();
}

export async function listTokenLedger(kv: KvStore): Promise<TokenLedgerEntry[]> {
  const idx = (await kv.get(tokenIndexKey())) as { ids?: string[] } | undefined;
  const out: TokenLedgerEntry[] = [];
  for (const id of idx?.ids ?? []) {
    const e = (await kv.get(tokenKey(id))) as TokenLedgerEntry | undefined;
    if (e) {
      out.push(e);
    }
  }
  return out;
}

export async function upsertTokenLedger(
  kv: KvStore,
  input: {
    platform: TokenLedgerEntry["platform"];
    label: string;
    ttlDays?: number;
    note?: string;
    markRotated?: boolean;
  },
): Promise<TokenLedgerEntry> {
  const ttl = input.ttlDays ?? DEFAULT_TOKEN_TTL_DAYS;
  const existing = (await listTokenLedger(kv)).find(
    (e) =>
      e.platform === input.platform &&
      e.label.toLowerCase() === input.label.toLowerCase(),
  );
  const now = new Date();
  const issuedAt = input.markRotated || !existing ? now.toISOString() : existing.issuedAt;
  const entry: TokenLedgerEntry = {
    id: existing?.id ?? newId("tok"),
    platform: input.platform,
    label: input.label,
    issuedAt,
    expiresAt: daysFromNow(ttl, new Date(issuedAt)),
    lastRotatedAt: input.markRotated ? now.toISOString() : existing?.lastRotatedAt ?? null,
    status: "ok",
    note: input.note ?? existing?.note ?? null,
  };
  const exp = new Date(entry.expiresAt).getTime();
  if (exp <= Date.now()) {
    entry.status = "expired";
  } else if (exp - Date.now() < 7 * 86_400_000) {
    entry.status = "due";
  } else if (input.markRotated) {
    entry.status = "rotated";
  }
  await kv.put(tokenKey(entry.id), entry);
  const idx = (await kv.get(tokenIndexKey())) as { ids?: string[] } | undefined;
  const ids = idx?.ids ?? [];
  if (!ids.includes(entry.id)) {
    ids.push(entry.id);
    await kv.put(tokenIndexKey(), { ids: ids.slice(-100), updatedAt: now.toISOString() });
  }
  return entry;
}

/**
 * Rule 11 — rotate / refresh credentials when due.
 * Attempts non-interactive refresh (gh auth refresh) when available;
 * always updates ledger TTL. Never prints secret values.
 */
export async function rotateDueTokens(kv: KvStore): Promise<{
  rotated: TokenLedgerEntry[];
  due: TokenLedgerEntry[];
  notes: string[];
}> {
  const notes: string[] = [];
  const ledger = await listTokenLedger(kv);
  // Ensure defaults exist for known platforms.
  const defaults: Array<TokenLedgerEntry["platform"]> = [
    "github",
    "bitbucket",
    "cursor",
  ];
  for (const platform of defaults) {
    if (!ledger.some((e) => e.platform === platform)) {
      await upsertTokenLedger(kv, {
        platform,
        label: `${platform}-primary`,
        note: "Auto-registered by security controls (90-day TTL).",
      });
    }
  }
  const fresh = await listTokenLedger(kv);
  const due = fresh.filter((e) => e.status === "due" || e.status === "expired");
  const rotated: TokenLedgerEntry[] = [];

  for (const entry of due) {
    if (entry.platform === "github") {
      const refresh = spawnSync(
        "gh",
        ["auth", "refresh", "-h", "github.com", "-s", "repo,read:org,workflow"],
        { encoding: "utf8", timeout: 45_000 },
      );
      if (refresh.status === 0) {
        notes.push("github: gh auth refresh ok");
      } else {
        notes.push(
          `github: gh auth refresh skipped/failed (${(refresh.stderr || refresh.stdout || "n/a").trim().slice(0, 120)}) — ledger TTL renewed; verify token still valid`,
        );
      }
    } else if (entry.platform === "bitbucket") {
      notes.push(
        "bitbucket: app-password rotation is registry-only here; regenerate in Atlassian if expired, then re-autoload env",
      );
    } else {
      notes.push(`${entry.platform}: ledger TTL renewed (provider-specific secret not rewritten in chat)`);
    }
    rotated.push(
      await upsertTokenLedger(kv, {
        platform: entry.platform,
        label: entry.label,
        markRotated: true,
        note: `Auto-rotated/extended at ${new Date().toISOString()} (Rule 11).`,
      }),
    );
  }
  return { rotated, due, notes };
}

type LockoutState = {
  failures: Array<{ at: number; reason: string }>;
  lockedUntil: number | null;
};

export async function isPrincipalLocked(
  kv: KvStore,
  principal: string,
): Promise<{ locked: boolean; lockedUntil: string | null }> {
  const state = (await kv.get(lockoutKey(principal))) as LockoutState | undefined;
  if (state?.lockedUntil && state.lockedUntil > Date.now()) {
    return { locked: true, lockedUntil: new Date(state.lockedUntil).toISOString() };
  }
  return { locked: false, lockedUntil: null };
}

export async function recordAccessAttempt(
  kv: KvStore,
  input: {
    platform: AccessAttempt["platform"];
    principal: string;
    success: boolean;
    reason: string;
    source?: string;
  },
): Promise<{ attempt: AccessAttempt; locked: boolean; alert: string | null }> {
  const lock = await isPrincipalLocked(kv, input.principal);
  if (lock.locked && !input.success) {
    const attempt: AccessAttempt = {
      id: newId("acc"),
      at: new Date().toISOString(),
      platform: input.platform,
      principal: input.principal,
      success: false,
      reason: `rejected: account locked until ${lock.lockedUntil}`,
      suspicious: true,
      source: input.source ?? null,
    };
    await persistAttempt(kv, attempt);
    return {
      attempt,
      locked: true,
      alert: `SECURITY: access blocked for ${input.principal} (lockout active until ${lock.lockedUntil}).`,
    };
  }

  const state = ((await kv.get(lockoutKey(input.principal))) as LockoutState | undefined) ?? {
    failures: [],
    lockedUntil: null,
  };
  const now = Date.now();
  state.failures = state.failures.filter((f) => now - f.at < DEFAULT_LOCKOUT_WINDOW_MS);

  let suspicious = false;
  let alert: string | null = null;
  let locked = false;

  if (input.success) {
    state.failures = [];
    state.lockedUntil = null;
  } else {
    state.failures.push({ at: now, reason: input.reason });
    suspicious = state.failures.length >= 3;
    if (state.failures.length >= DEFAULT_LOCKOUT_MAX_FAILURES) {
      state.lockedUntil = now + DEFAULT_LOCKOUT_DURATION_MS;
      locked = true;
      suspicious = true;
      alert = `SECURITY ALERT: brute-force lockout for ${input.principal} after ${state.failures.length} failures. Locked ${DEFAULT_LOCKOUT_DURATION_MS / 60000} min.`;
    } else if (suspicious) {
      alert = `SECURITY: repeated failed access for ${input.principal} (${state.failures.length} in window).`;
    }
  }
  await kv.put(lockoutKey(input.principal), state);

  const attempt: AccessAttempt = {
    id: newId("acc"),
    at: new Date().toISOString(),
    platform: input.platform,
    principal: input.principal,
    success: input.success,
    reason: input.reason,
    suspicious,
    source: input.source ?? null,
  };
  await persistAttempt(kv, attempt);
  return { attempt, locked, alert };
}

async function persistAttempt(kv: KvStore, attempt: AccessAttempt): Promise<void> {
  await kv.put(accessKey(attempt.id), attempt);
  const idx = (await kv.get(accessIndexKey())) as { ids?: string[] } | undefined;
  const ids = [...(idx?.ids ?? []), attempt.id].slice(-500);
  await kv.put(accessIndexKey(), { ids, updatedAt: attempt.at });
}

export async function listAccessAudit(
  kv: KvStore,
  limit = 50,
): Promise<AccessAttempt[]> {
  const idx = (await kv.get(accessIndexKey())) as { ids?: string[] } | undefined;
  const out: AccessAttempt[] = [];
  for (const id of [...(idx?.ids ?? [])].reverse()) {
    const a = (await kv.get(accessKey(id))) as AccessAttempt | undefined;
    if (a) {
      out.push(a);
    }
    if (out.length >= limit) {
      break;
    }
  }
  return out;
}

/** Rule 13 — check org/user 2FA expectations via GitHub when possible. */
export async function checkTwoFactorPolicy(octokit: {
  rest: {
    users: { getAuthenticated: () => Promise<{ data: Record<string, unknown> }> };
    orgs: {
      listForAuthenticatedUser: (p: {
        per_page: number;
      }) => Promise<{ data: Array<{ login: string }> }>;
    };
  };
  request: (
    route: string,
    params?: Record<string, unknown>,
  ) => Promise<{ data: Record<string, unknown> }>;
}): Promise<{
  ok: boolean;
  userLogin: string | null;
  user2faEnabled: boolean | null;
  orgRequire2fa: Array<{ org: string; twoFactorRequirementEnabled: boolean | null }>;
  policy: string;
  gaps: string[];
}> {
  const gaps: string[] = [];
  let userLogin: string | null = null;
  let user2faEnabled: boolean | null = null;
  try {
    const me = await octokit.rest.users.getAuthenticated();
    userLogin =
      typeof me.data.login === "string" ? me.data.login : null;
    user2faEnabled =
      typeof me.data.two_factor_authentication === "boolean"
        ? me.data.two_factor_authentication
        : null;
    if (user2faEnabled === false) {
      gaps.push("Authenticated GitHub user does not have 2FA enabled.");
    }
  } catch {
    gaps.push("Could not read GitHub user 2FA status.");
  }

  const orgRequire2fa: Array<{
    org: string;
    twoFactorRequirementEnabled: boolean | null;
  }> = [];
  try {
    const orgs = await octokit.rest.orgs.listForAuthenticatedUser({
      per_page: 30,
    });
    for (const org of orgs.data) {
      try {
        const { data } = await octokit.request("GET /orgs/{org}", {
          org: org.login,
        });
        const enabled =
          typeof data.two_factor_requirement_enabled === "boolean"
            ? data.two_factor_requirement_enabled
            : null;
        orgRequire2fa.push({
          org: org.login,
          twoFactorRequirementEnabled: enabled,
        });
        if (enabled === false) {
          gaps.push(`Org ${org.login} does not require 2FA for members.`);
        }
      } catch {
        orgRequire2fa.push({
          org: org.login,
          twoFactorRequirementEnabled: null,
        });
      }
    }
  } catch {
    // no orgs
  }

  return {
    ok: gaps.length === 0,
    userLogin,
    user2faEnabled,
    orgRequire2fa,
    policy:
      "Rule 13: 2FA is mandatory for the human owner and anyone with repo access (GitHub/Bitbucket). Enforce org 2FA requirement where possible.",
    gaps,
  };
}

/** Rule 15 — host hardening snapshot (ports + update hints). */
export function checkHostHardening(): {
  ok: boolean;
  listeningPorts: number[];
  unexpectedPorts: number[];
  allowedPorts: number[];
  autoUpdateHint: string;
  notes: string[];
} {
  const allowed = new Set([22, 80, 443, 3000, 8080]); // 3000 = agent-sdk playground default
  const notes: string[] = [];
  const listeningPorts: number[] = [];

  const ss = spawnSync("ss", ["-tuln"], { encoding: "utf8", timeout: 10_000 });
  const source = ss.status === 0 ? ss.stdout : "";
  if (!source) {
    const netstat = spawnSync("netstat", ["-tuln"], {
      encoding: "utf8",
      timeout: 10_000,
    });
    if (netstat.status === 0) {
      parsePorts(netstat.stdout, listeningPorts);
    } else {
      notes.push("Could not list listening ports (ss/netstat unavailable).");
    }
  } else {
    parsePorts(source, listeningPorts);
  }

  const unexpectedPorts = [...new Set(listeningPorts)].filter((p) => !allowed.has(p));
  if (unexpectedPorts.length > 0) {
    notes.push(
      `Unexpected listening ports: ${unexpectedPorts.join(", ")}. Close unless required.`,
    );
  }

  // Auto-update: detect package managers / timers (read-only).
  const systemctl = spawnSync(
    "systemctl",
    ["is-enabled", "apt-daily-upgrade.timer"],
    { encoding: "utf8", timeout: 5_000 },
  );
  let autoUpdateHint =
    "Prefer unattended-upgrades / apt-daily-upgrade (or distro equivalent) enabled on the governor host.";
  if (systemctl.status === 0 && systemctl.stdout.trim() === "enabled") {
    autoUpdateHint = "apt-daily-upgrade.timer is enabled.";
  } else {
    notes.push("Confirm automatic OS security updates are enabled on this host.");
  }

  return {
    ok: unexpectedPorts.length === 0,
    listeningPorts: [...new Set(listeningPorts)].sort((a, b) => a - b),
    unexpectedPorts,
    allowedPorts: [...allowed].sort((a, b) => a - b),
    autoUpdateHint,
    notes,
  };
}

function parsePorts(text: string, out: number[]): void {
  for (const line of text.split("\n")) {
    const m = /:(\d+)\s/.exec(line) || /[\d.]+:(\d+)\s/.exec(line);
    if (m) {
      const p = Number(m[1]);
      if (Number.isFinite(p) && p > 0 && p < 65536) {
        out.push(p);
      }
    }
  }
}
