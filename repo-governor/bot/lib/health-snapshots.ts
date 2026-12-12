/**
 * Rule 9 — persist and list per-repo health snapshots (KV).
 */

type KvStore = {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
};

export type RepoHealthSnapshot = {
  id: string;
  platform: "github" | "bitbucket" | "git";
  fullName: string;
  recordedAt: string;
  defaultBranch: string | null;
  openPrCount: number;
  stalePrCount: number;
  branchesBehindBase: number;
  branchProtectionOk: boolean | null;
  tagProtectionOk: boolean | null;
  alerts: string[];
  summary: string;
  raw?: Record<string, unknown>;
};

const INDEX_KEY = "health-snapshot-index";

function snapKey(platform: string, fullName: string): string {
  return `health-snapshot:${platform}:${fullName}`;
}

function newId(): string {
  return `hs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export async function saveHealthSnapshot(
  kv: KvStore,
  snap: Omit<RepoHealthSnapshot, "id" | "recordedAt"> & {
    id?: string;
    recordedAt?: string;
  },
): Promise<RepoHealthSnapshot> {
  const recordedAt = snap.recordedAt ?? new Date().toISOString();
  const entry: RepoHealthSnapshot = {
    ...snap,
    id: snap.id ?? newId(),
    recordedAt,
  };
  await kv.put(snapKey(entry.platform, entry.fullName), entry);
  const idx = (await kv.get(INDEX_KEY)) as { ids?: string[] } | undefined;
  const marker = `${entry.platform}:${entry.fullName}`;
  const ids = idx?.ids ?? [];
  const next = ids.includes(marker) ? ids : [...ids, marker].slice(-300);
  await kv.put(INDEX_KEY, { ids: next, updatedAt: recordedAt });
  return entry;
}

export async function getHealthSnapshot(
  kv: KvStore,
  platform: RepoHealthSnapshot["platform"],
  fullName: string,
): Promise<RepoHealthSnapshot | null> {
  const record = (await kv.get(snapKey(platform, fullName))) as
    | RepoHealthSnapshot
    | undefined;
  return record ?? null;
}

export async function listHealthSnapshots(
  kv: KvStore,
  limit = 50,
): Promise<RepoHealthSnapshot[]> {
  const idx = (await kv.get(INDEX_KEY)) as { ids?: string[] } | undefined;
  const ids = idx?.ids ?? [];
  const out: RepoHealthSnapshot[] = [];
  for (const marker of [...ids].reverse()) {
    const [platform, ...rest] = marker.split(":");
    const fullName = rest.join(":");
    if (!platform || !fullName) {
      continue;
    }
    const snap = await getHealthSnapshot(
      kv,
      platform as RepoHealthSnapshot["platform"],
      fullName,
    );
    if (snap) {
      out.push(snap);
    }
    if (out.length >= limit) {
      break;
    }
  }
  return out;
}
