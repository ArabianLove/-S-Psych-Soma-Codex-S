/**
 * Rule 6 — durable, human-readable governance action log (KV).
 */

type KvStore = {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
};

export type GovernanceLogEntry = {
  id: string;
  action: string;
  platform: "github" | "bitbucket" | "git" | "all";
  repos: string[];
  scope: string;
  summary: string;
  nextStep: string | null;
  recordedAt: string;
  sessionId: string;
  relatedApprovalId?: string | null;
};

const GLOBAL_INDEX = "governance-log:global";

function entryKey(id: string): string {
  return `governance-entry:${id}`;
}

function newId(): string {
  return `gov_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function readGlobalIndex(kv: KvStore): Promise<string[]> {
  const raw = (await kv.get(GLOBAL_INDEX)) as { ids?: string[] } | undefined;
  return raw?.ids ?? [];
}

async function writeGlobalIndex(kv: KvStore, ids: string[]): Promise<void> {
  await kv.put(GLOBAL_INDEX, {
    ids: ids.slice(-500),
    updatedAt: new Date().toISOString(),
  });
}

export async function appendGovernanceLog(
  kv: KvStore,
  input: {
    action: string;
    summary: string;
    sessionId: string;
    platform?: GovernanceLogEntry["platform"];
    repos?: string[];
    nextStep?: string | null;
    relatedApprovalId?: string | null;
  },
): Promise<GovernanceLogEntry> {
  const id = newId();
  const repos = input.repos ?? [];
  const entry: GovernanceLogEntry = {
    id,
    action: input.action,
    platform: input.platform ?? "all",
    repos,
    scope: repos.length > 0 ? "repos" : "account",
    summary: input.summary,
    nextStep: input.nextStep ?? null,
    recordedAt: new Date().toISOString(),
    sessionId: input.sessionId,
    relatedApprovalId: input.relatedApprovalId ?? null,
  };
  await kv.put(entryKey(id), entry);
  const ids = await readGlobalIndex(kv);
  ids.push(id);
  await writeGlobalIndex(kv, ids);

  const sessionKey = `governance-log:${input.sessionId}`;
  const session = (await kv.get(sessionKey)) as { entries?: string[] } | undefined;
  const sessionIds = [...(session?.entries ?? []), id].slice(-100);
  await kv.put(sessionKey, {
    entries: sessionIds,
    updatedAt: entry.recordedAt,
  });

  return entry;
}

export async function listGovernanceLog(
  kv: KvStore,
  options?: { limit?: number; sessionId?: string },
): Promise<GovernanceLogEntry[]> {
  const limit = Math.min(Math.max(options?.limit ?? 50, 1), 200);
  let ids: string[];
  if (options?.sessionId) {
    const session = (await kv.get(`governance-log:${options.sessionId}`)) as
      | { entries?: string[] }
      | undefined;
    ids = session?.entries ?? [];
  } else {
    ids = await readGlobalIndex(kv);
  }
  const out: GovernanceLogEntry[] = [];
  for (const id of [...ids].reverse()) {
    const key = id.startsWith("gov_") ? entryKey(id) : id.startsWith("governance:")
      ? id
      : entryKey(id);
    const record = (await kv.get(key)) as GovernanceLogEntry | undefined;
    if (record) {
      out.push(record);
    }
    if (out.length >= limit) {
      break;
    }
  }
  return out;
}
