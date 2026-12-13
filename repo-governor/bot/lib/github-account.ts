import type { Octokit } from "@octokit/rest";

/**
 * GitHub perimeter: **all** repositories reachable by the authenticated
 * user (owner, collaborator, org member). No fixed catalog. Optional
 * `owner` filter narrows results only when the user asks.
 *
 * `GITHUB_ACCOUNT_OWNER` is a preferred label / hint (ArabianLove), not
 * an exclusion list — discovery still returns every other accessible repo.
 */
export const GITHUB_ACCOUNT_OWNER = "ArabianLove";

export type ListedRepo = {
  platform: "github";
  fullName: string;
  name: string;
  owner: string;
  private: boolean;
  description: string | null;
  defaultBranch: string;
  htmlUrl: string;
  updatedAt: string | null;
  pushedAt: string | null;
  language: string | null;
  archived: boolean;
  fork: boolean;
};

type RawRepo = {
  full_name?: string;
  name?: string;
  private?: boolean;
  description?: string | null;
  default_branch?: string;
  html_url?: string;
  updated_at?: string | null;
  pushed_at?: string | null;
  language?: string | null;
  archived?: boolean;
  fork?: boolean;
  owner?: { login?: string };
};

function normalizeRepo(raw: RawRepo): ListedRepo | null {
  const fullName = raw.full_name;
  const name = raw.name;
  if (!fullName || !name) {
    return null;
  }
  const owner = raw.owner?.login ?? fullName.split("/")[0] ?? "";
  return {
    platform: "github",
    fullName,
    name,
    owner,
    private: Boolean(raw.private),
    description: raw.description ?? null,
    defaultBranch: raw.default_branch ?? "main",
    htmlUrl: raw.html_url ?? `https://github.com/${fullName}`,
    updatedAt: raw.updated_at ?? null,
    pushedAt: raw.pushed_at ?? null,
    language: raw.language ?? null,
    archived: Boolean(raw.archived),
    fork: Boolean(raw.fork),
  };
}

function mergeRawRepos(...batches: RawRepo[][]): RawRepo[] {
  const byFullName = new Map<string, RawRepo>();
  for (const batch of batches) {
    for (const item of batch) {
      const key = (item.full_name ?? "").toLowerCase();
      if (!key) {
        continue;
      }
      byFullName.set(key, item);
    }
  }
  return [...byFullName.values()];
}

function sortByUpdatedDesc(a: ListedRepo, b: ListedRepo): number {
  const at = a.updatedAt ?? "";
  const bt = b.updatedAt ?? "";
  return bt.localeCompare(at);
}

async function fetchAuthenticatedRepos(
  octokit: Octokit,
): Promise<RawRepo[] | null> {
  try {
    return (await octokit.paginate(
      octokit.rest.repos.listForAuthenticatedUser,
      {
        affiliation: "owner,collaborator,organization_member",
        per_page: 100,
        sort: "updated",
        direction: "desc",
      },
    )) as RawRepo[];
  } catch {
    return null;
  }
}

async function fetchOwnerRepos(
  octokit: Octokit,
  owner: string,
): Promise<RawRepo[]> {
  return (await octokit.paginate(octokit.rest.repos.listForUser, {
    username: owner,
    type: "all",
    per_page: 100,
    sort: "updated",
    direction: "desc",
  })) as RawRepo[];
}

/**
 * Discover every GitHub repository visible to the signed-in user.
 * By default includes archived and forks (full perimeter). Pass filters
 * only when the user explicitly wants a subset.
 */
export async function listAccountRepos(
  octokit: Octokit,
  options?: {
    /** Optional owner filter; omit for the full authenticated set. */
    owner?: string;
    includeArchived?: boolean;
    includeForks?: boolean;
    query?: string;
    limit?: number;
    offset?: number;
  },
): Promise<{
  platform: "github";
  ownerFilter: string | null;
  preferredOwnerHint: string;
  totalMatched: number;
  offset: number;
  limit: number;
  hasMore: boolean;
  nextOffset: number | null;
  repos: ListedRepo[];
}> {
  const ownerFilter = options?.owner?.trim() || null;
  // Full perimeter defaults: include archived + forks unless user filters.
  const includeArchived = options?.includeArchived ?? true;
  const includeForks = options?.includeForks ?? true;
  const limit = Math.min(Math.max(options?.limit ?? 100, 1), 500);
  const offset = Math.max(options?.offset ?? 0, 0);
  const query = (options?.query ?? "").trim().toLowerCase();

  const authRaw = await fetchAuthenticatedRepos(octokit);
  const hintRaw = await fetchOwnerRepos(octokit, GITHUB_ACCOUNT_OWNER).catch(
    () => [] as RawRepo[],
  );
  const extraOwnerRaw =
    ownerFilter &&
    ownerFilter.toLowerCase() !== GITHUB_ACCOUNT_OWNER.toLowerCase()
      ? await fetchOwnerRepos(octokit, ownerFilter).catch(() => [] as RawRepo[])
      : [];

  const raw = mergeRawRepos(hintRaw, extraOwnerRaw, authRaw ?? []);

  const matched: ListedRepo[] = [];
  for (const item of raw) {
    const normalized = normalizeRepo(item);
    if (!normalized) {
      continue;
    }
    if (
      ownerFilter &&
      normalized.owner.toLowerCase() !== ownerFilter.toLowerCase()
    ) {
      continue;
    }
    if (!includeArchived && normalized.archived) {
      continue;
    }
    if (!includeForks && normalized.fork) {
      continue;
    }
    if (
      query &&
      !normalized.fullName.toLowerCase().includes(query) &&
      !(normalized.description ?? "").toLowerCase().includes(query)
    ) {
      continue;
    }
    matched.push(normalized);
  }

  matched.sort(sortByUpdatedDesc);
  const totalMatched = matched.length;
  const repos = matched.slice(offset, offset + limit);
  const nextOffset = offset + repos.length;
  const hasMore = nextOffset < totalMatched;

  return {
    platform: "github",
    ownerFilter,
    preferredOwnerHint: GITHUB_ACCOUNT_OWNER,
    totalMatched,
    offset,
    limit,
    hasMore,
    nextOffset: hasMore ? nextOffset : null,
    repos,
  };
}

export function parseOwnerRepo(
  fullName: string,
): { owner: string; repo: string } | null {
  const parts = fullName
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\.git$/, "")
    .split("/");
  if (parts.length < 2 || !parts[0] || !parts[1]) {
    return null;
  }
  return { owner: parts[0], repo: parts[1] };
}

export type RepoSnapshotOk = {
  ok: true;
  platform: "github";
  fullName: string;
  description: string | null;
  defaultBranch: string;
  htmlUrl: string;
  openPullRequests: Array<{
    number: number;
    title: string;
    url: string;
    draft: boolean;
    author: string | null;
  }>;
  openIssues: Array<{
    number: number;
    title: string;
    url: string;
    author: string | null;
  }>;
  branches: string[];
};

export type RepoSnapshotErr = { ok: false; error: string };

const SNAPSHOT_ISSUE_LIMIT = 20;
const SNAPSHOT_PR_LIMIT = 20;
const SNAPSHOT_BRANCH_LIMIT = 20;

/** Snapshot any GitHub repo the token can read — full perimeter. */
export async function getRepoSnapshot(
  octokit: Octokit,
  fullName: string,
): Promise<RepoSnapshotOk | RepoSnapshotErr> {
  const parsed = parseOwnerRepo(fullName);
  if (!parsed) {
    return {
      ok: false,
      error: `Need owner/name like owner/my-repo. Got: ${fullName}`,
    };
  }

  try {
    const { data: repo } = await octokit.rest.repos.get({
      owner: parsed.owner,
      repo: parsed.repo,
    });

    const [pulls, issuePages, branches] = await Promise.all([
      octokit.rest.pulls.list({
        owner: parsed.owner,
        repo: parsed.repo,
        state: "open",
        per_page: SNAPSHOT_PR_LIMIT,
      }),
      octokit.paginate(octokit.rest.issues.listForRepo, {
        owner: parsed.owner,
        repo: parsed.repo,
        state: "open",
        per_page: 100,
      }),
      octokit.rest.repos.listBranches({
        owner: parsed.owner,
        repo: parsed.repo,
        per_page: SNAPSHOT_BRANCH_LIMIT,
      }),
    ]);

    const openIssues = issuePages
      .filter((issue) => !issue.pull_request)
      .slice(0, SNAPSHOT_ISSUE_LIMIT)
      .map((issue) => ({
        number: issue.number,
        title: issue.title,
        url: issue.html_url,
        author: issue.user?.login ?? null,
      }));

    return {
      ok: true,
      platform: "github",
      fullName: repo.full_name ?? `${parsed.owner}/${parsed.repo}`,
      description: repo.description ?? null,
      defaultBranch: repo.default_branch ?? "main",
      htmlUrl:
        repo.html_url ?? `https://github.com/${parsed.owner}/${parsed.repo}`,
      openPullRequests: pulls.data.map((pr) => ({
        number: pr.number,
        title: pr.title,
        url: pr.html_url,
        draft: Boolean(pr.draft),
        author: pr.user?.login ?? null,
      })),
      openIssues,
      branches: branches.data.map((b) => b.name),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message };
  }
}
