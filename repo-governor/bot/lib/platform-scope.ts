/**
 * Full governance perimeter — no platform and no user repo is out of scope
 * by default.
 *
 * The governor must discover and oversee **all** repositories the user can
 * access on:
 *   1) GitHub
 *   2) Local Git (working copies / remotes on disk)
 *   3) Bitbucket
 *
 * Never hardcode a fixed repo catalog. Filters (query / archived) are only
 * applied when the user asks; discovery itself returns the full set.
 */

export const GOVERNED_PLATFORMS = ["github", "git", "bitbucket"] as const;
export type GovernedPlatform = (typeof GOVERNED_PLATFORMS)[number];

export const FULL_PERIMETER_POLICY = {
  platforms: GOVERNED_PLATFORMS,
  excludeNoneByDefault: true,
  note:
    "Dynamic discovery covers every accessible repository on GitHub, local Git, and Bitbucket. No repo is excluded from the governance perimeter unless the user explicitly filters.",
} as const;

/** Preferred local search roots for Git working copies (expandable via env). */
export function localGitSearchRoots(): string[] {
  const fromEnv = (process.env.GIT_REPO_ROOTS ?? "")
    .split(/[:;,]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const defaults = [
    process.cwd(),
    "/agent/repos",
    `${process.env.HOME ?? ""}/repos`,
    `${process.env.HOME ?? ""}/src`,
    `${process.env.HOME ?? ""}/code`,
    `${process.env.HOME ?? ""}/projects`,
  ].filter(Boolean);
  return [...new Set([...fromEnv, ...defaults])];
}
