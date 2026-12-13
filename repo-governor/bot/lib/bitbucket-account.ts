/**
 * Bitbucket Cloud discovery — full perimeter for the authenticated user.
 * Uses BITBUCKET_TOKEN / BITBUCKET_USERNAME from env (autoload) or
 * workspace hint. No fixed repo catalog.
 */

export type ListedBitbucketRepo = {
  platform: "bitbucket";
  fullName: string;
  name: string;
  workspace: string;
  private: boolean;
  description: string | null;
  htmlUrl: string;
  updatedAt: string | null;
  language: string | null;
};

type BbRepo = {
  full_name?: string;
  name?: string;
  description?: string | null;
  is_private?: boolean;
  links?: { html?: { href?: string } };
  updated_on?: string;
  language?: string | null;
  workspace?: { slug?: string };
};

function authHeader(): { header: string; mode: string } | null {
  const token =
    process.env.BITBUCKET_TOKEN?.trim() ||
    process.env.BITBUCKET_APP_PASSWORD?.trim() ||
    "";
  const user = process.env.BITBUCKET_USERNAME?.trim() || "";
  if (!token) {
    return null;
  }
  if (user) {
    const basic = Buffer.from(`${user}:${token}`).toString("base64");
    return { header: `Basic ${basic}`, mode: "basic" };
  }
  return { header: `Bearer ${token}`, mode: "bearer" };
}

/**
 * List every Bitbucket Cloud repository visible with the current token
 * (role=member pages through the entire set).
 */
export async function listBitbucketRepos(options?: {
  query?: string;
  limit?: number;
  offset?: number;
  workspace?: string;
}): Promise<{
  platform: "bitbucket";
  totalMatched: number;
  offset: number;
  limit: number;
  hasMore: boolean;
  nextOffset: number | null;
  authMode: string | null;
  repos: ListedBitbucketRepo[];
  error?: string;
}> {
  const limit = Math.min(Math.max(options?.limit ?? 100, 1), 500);
  const offset = Math.max(options?.offset ?? 0, 0);
  const query = (options?.query ?? "").trim().toLowerCase();
  const auth = authHeader();
  if (!auth) {
    return {
      platform: "bitbucket",
      totalMatched: 0,
      offset,
      limit,
      hasMore: false,
      nextOffset: null,
      authMode: null,
      repos: [],
      error:
        "BITBUCKET_TOKEN (and optionally BITBUCKET_USERNAME) not found after autoload. Connect Bitbucket in Cursor account or set env/vault — never paste in chat.",
    };
  }

  const matched: ListedBitbucketRepo[] = [];
  let url: string | null = options?.workspace
    ? `https://api.bitbucket.org/2.0/repositories/${encodeURIComponent(options.workspace)}?pagelen=100`
    : "https://api.bitbucket.org/2.0/repositories?role=member&pagelen=100";

  try {
    while (url) {
      const res = await fetch(url, {
        headers: {
          authorization: auth.header,
          accept: "application/json",
        },
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) {
        return {
          platform: "bitbucket",
          totalMatched: 0,
          offset,
          limit,
          hasMore: false,
          nextOffset: null,
          authMode: auth.mode,
          repos: [],
          error: `Bitbucket HTTP ${res.status}`,
        };
      }
      const body = (await res.json()) as {
        values?: BbRepo[];
        next?: string;
      };
      for (const item of body.values ?? []) {
        const fullName = item.full_name;
        const name = item.name;
        if (!fullName || !name) {
          continue;
        }
        const workspace =
          item.workspace?.slug ?? fullName.split("/")[0] ?? "";
        const description = item.description ?? null;
        if (
          query &&
          !fullName.toLowerCase().includes(query) &&
          !(description ?? "").toLowerCase().includes(query)
        ) {
          continue;
        }
        matched.push({
          platform: "bitbucket",
          fullName,
          name,
          workspace,
          private: Boolean(item.is_private),
          description,
          htmlUrl:
            item.links?.html?.href ??
            `https://bitbucket.org/${fullName}`,
          updatedAt: item.updated_on ?? null,
          language: item.language ?? null,
        });
      }
      url = body.next ?? null;
    }
  } catch (err) {
    return {
      platform: "bitbucket",
      totalMatched: 0,
      offset,
      limit,
      hasMore: false,
      nextOffset: null,
      authMode: auth.mode,
      repos: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }

  matched.sort((a, b) =>
    (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""),
  );
  const totalMatched = matched.length;
  const repos = matched.slice(offset, offset + limit);
  const next = offset + repos.length;
  const hasMore = next < totalMatched;
  return {
    platform: "bitbucket",
    totalMatched,
    offset,
    limit,
    hasMore,
    nextOffset: hasMore ? next : null,
    authMode: auth.mode,
    repos,
  };
}
