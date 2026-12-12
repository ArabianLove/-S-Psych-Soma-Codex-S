/**
 * Automatic credential discovery for review connections.
 *
 * Never logs or returns secret values — only source labels + present/missing.
 * Loads into process.env when a value is found and the env slot is empty.
 */

import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const HERE = dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = resolve(HERE, "../..");

/** Env names the runtime understands (values never echoed). */
export const KNOWN_SECRET_NAMES = [
  "CURSOR_API_KEY",
  "CURSOR_API_KEY_FILE",
  "CURSOR_SERVICE_ACCOUNT_KEY",
  "GITHUB_TOKEN",
  "GH_TOKEN",
  "CODERABBIT_API_KEY",
  "CODACY_API_TOKEN",
  "CODACY_API_KEY",
  "BITBUCKET_TOKEN",
  "BITBUCKET_APP_PASSWORD",
  "BITBUCKET_USERNAME",
  "BITBUCKET_WEBHOOK_SECRET",
  "GIT_REPO_ROOTS",
  "OPENAI_API_KEY",
  "ANTHROPIC_API_KEY",
  "XAI_API_KEY",
  "GOOGLE_API_KEY",
] as const;

export type SecretName = (typeof KNOWN_SECRET_NAMES)[number];

export type CredentialSourceKind =
  | "process_env"
  | "dotenv"
  | "key_file"
  | "gh_cli"
  | "vault_file"
  | "agent_sdk_login"
  | "none";

export type FoundCredential = {
  name: SecretName | string;
  present: boolean;
  source: CredentialSourceKind;
  sourcePath?: string;
  loadedIntoEnv: boolean;
};

function parseDotEnv(contents: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of contents.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const eq = trimmed.indexOf("=");
    if (eq <= 0) {
      continue;
    }
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key) {
      out[key] = val;
    }
  }
  return out;
}

function tryRead(path: string): string | null {
  try {
    if (!existsSync(path)) {
      return null;
    }
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

function setEnvIfEmpty(name: string, value: string): boolean {
  if (process.env[name] && process.env[name]!.trim()) {
    return false;
  }
  process.env[name] = value;
  return true;
}

function candidateDotEnvPaths(): string[] {
  return [
    join(PROJECT_ROOT, ".env.local"),
    join(PROJECT_ROOT, ".env"),
    join(PROJECT_ROOT, ".env.development"),
    join(PROJECT_ROOT, "..", ".env.local"),
    join(PROJECT_ROOT, "..", ".env"),
  ];
}

function candidateVaultPaths(): string[] {
  const home = homedir();
  return [
    join(PROJECT_ROOT, "secrets.json"),
    join(PROJECT_ROOT, "vault.json"),
    join(PROJECT_ROOT, ".vault", "secrets.json"),
    join(PROJECT_ROOT, "bot", "config", "secrets.json"),
    join(PROJECT_ROOT, "..", "secrets.json"),
    join(home, ".config", "repo-governor", "secrets.json"),
    join(home, ".cursor", "secrets.json"),
  ];
}

function flattenVault(obj: unknown, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return out;
  }
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const key = prefix ? `${prefix}_${k}` : k;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      out[key] = String(v);
      out[k] = String(v);
    } else if (v && typeof v === "object") {
      Object.assign(out, flattenVault(v, key));
    }
  }
  return out;
}

function resolveKeyFile(raw: string): string {
  if (isAbsolute(raw)) {
    return raw;
  }
  return resolve(PROJECT_ROOT, raw);
}

function tryGhToken(): string | null {
  try {
    const token = execFileSync("gh", ["auth", "token"], {
      encoding: "utf8",
      timeout: 8_000,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return token || null;
  } catch {
    return null;
  }
}

function cursorLoginPresent(): boolean {
  try {
    const raw = execFileSync(
      "npx",
      ["@grok/agent-sdk", "whoami", "--json"],
      {
        encoding: "utf8",
        timeout: 20_000,
        cwd: PROJECT_ROOT,
        stdio: ["ignore", "pipe", "pipe"],
        env: process.env,
      },
    );
    const parsed = JSON.parse(raw) as { error?: unknown; user?: unknown; email?: unknown };
    return !parsed.error && Boolean(parsed.user || parsed.email || raw.includes("login"));
  } catch {
    return false;
  }
}

/**
 * Discover credentials from env, dotenv, vault files, key files, and gh CLI.
 * Writes non-secret metadata to bot/config/reviewer-runtime.autogen.json.
 */
export function autoloadCredentials(): {
  found: FoundCredential[];
  cursorAuthReady: boolean;
  githubAuthReady: boolean;
  overlay: {
    rabbitKeyPresent: boolean;
    codacyKeyPresent: boolean;
  };
  runtimeConfigPath: string;
  notes: string[];
} {
  const found: FoundCredential[] = [];
  const notes: string[] = [];
  const bag: Record<string, { value: string; source: CredentialSourceKind; path?: string }> =
    {};

  // 1) process env already set
  for (const name of KNOWN_SECRET_NAMES) {
    const v = process.env[name];
    if (v && v.trim()) {
      bag[name] = { value: v.trim(), source: "process_env" };
    }
  }

  // 2) dotenv files
  for (const path of candidateDotEnvPaths()) {
    const text = tryRead(path);
    if (!text) {
      continue;
    }
    const parsed = parseDotEnv(text);
    for (const name of KNOWN_SECRET_NAMES) {
      if (bag[name]) {
        continue;
      }
      if (parsed[name]?.trim()) {
        bag[name] = {
          value: parsed[name].trim(),
          source: "dotenv",
          path,
        };
      }
    }
  }

  // 3) vault JSON files
  for (const path of candidateVaultPaths()) {
    const text = tryRead(path);
    if (!text) {
      continue;
    }
    try {
      const json = JSON.parse(text) as unknown;
      const flat = flattenVault(json);
      for (const name of KNOWN_SECRET_NAMES) {
        if (bag[name]) {
          continue;
        }
        const aliases = [name, name.toLowerCase(), name.replace(/_/g, "")];
        for (const a of aliases) {
          if (flat[a]?.trim()) {
            bag[name] = {
              value: flat[a].trim(),
              source: "vault_file",
              path,
            };
            break;
          }
        }
      }
    } catch {
      notes.push(`Skipped unreadable vault JSON at ${path}`);
    }
  }

  // 4) CURSOR_API_KEY_FILE → load file contents into CURSOR_API_KEY
  const keyFileRef =
    bag.CURSOR_API_KEY_FILE?.value || process.env.CURSOR_API_KEY_FILE;
  if (keyFileRef) {
    const abs = resolveKeyFile(keyFileRef);
    const contents = tryRead(abs)?.trim();
    if (contents && !bag.CURSOR_API_KEY) {
      bag.CURSOR_API_KEY = {
        value: contents,
        source: "key_file",
        path: abs,
      };
    }
  }

  // 5) gh auth token → GITHUB_TOKEN
  if (!bag.GITHUB_TOKEN && !bag.GH_TOKEN) {
    const token = tryGhToken();
    if (token) {
      bag.GITHUB_TOKEN = { value: token, source: "gh_cli" };
      notes.push("Imported GitHub token from `gh auth token` (value not stored in git).");
    }
  }

  // Apply into process.env
  for (const [name, meta] of Object.entries(bag)) {
    const loaded = setEnvIfEmpty(name, meta.value);
    found.push({
      name,
      present: true,
      source: meta.source,
      sourcePath: meta.path,
      loadedIntoEnv: loaded || Boolean(process.env[name]),
    });
  }

  // Mark known absences
  for (const name of KNOWN_SECRET_NAMES) {
    if (!found.some((f) => f.name === name)) {
      found.push({
        name,
        present: false,
        source: "none",
        loadedIntoEnv: false,
      });
    }
  }

  const cursorFromEnv = Boolean(
    process.env.CURSOR_API_KEY?.trim() ||
      process.env.CURSOR_SERVICE_ACCOUNT_KEY?.trim(),
  );
  const cursorLogin = cursorLoginPresent();
  if (cursorLogin && !cursorFromEnv) {
    found.push({
      name: "CURSOR_LOGIN_SESSION",
      present: true,
      source: "agent_sdk_login",
      loadedIntoEnv: false,
    });
  }

  const cursorAuthReady = cursorFromEnv || cursorLogin;
  const githubAuthReady = Boolean(
    process.env.GITHUB_TOKEN?.trim() ||
      process.env.GH_TOKEN?.trim(),
  );

  const runtimeDir = join(PROJECT_ROOT, ".agent-serve");
  mkdirSync(runtimeDir, { recursive: true });
  const runtimeConfigPath = join(runtimeDir, "reviewer-runtime.autogen.json");
  const runtime = {
    generatedAt: new Date().toISOString(),
    cursorAuthReady,
    githubAuthReady,
    credentials: found.map((f) => ({
      name: f.name,
      present: f.present,
      source: f.source,
      sourcePath: f.sourcePath ?? null,
      loadedIntoEnv: f.loadedIntoEnv,
    })),
    unifiedModelPath:
      "All five reviewers call via Agent SDK task→subagent model.id (Cursor router). Per-provider LLM keys are optional unused overlays.",
    overlays: {
      rabbit: {
        env: "CODERABBIT_API_KEY",
        present: Boolean(process.env.CODERABBIT_API_KEY?.trim()),
        fallback: "cursor_model reviewer-rabbit / gemini-3.1-pro",
      },
      codacy: {
        env: "CODACY_API_TOKEN|CODACY_API_KEY",
        present: Boolean(
          process.env.CODACY_API_TOKEN?.trim() ||
            process.env.CODACY_API_KEY?.trim(),
        ),
        fallback: "cursor_model reviewer-codacy / gpt-5.4-mini",
      },
    },
  };
  writeFileSync(runtimeConfigPath, `${JSON.stringify(runtime, null, 2)}\n`);

  if (!cursorAuthReady) {
    notes.push(
      "Cursor auth missing for model turns. Automated search found no CURSOR_API_KEY / service account / agent-sdk login. One manual step: `npx @grok/agent-sdk login` or set CURSOR_API_KEY in the environment / secret store (never paste in chat).",
    );
  } else {
    notes.push("Cursor model router credentials resolved automatically.");
  }
  if (githubAuthReady) {
    notes.push("GitHub credentials resolved automatically.");
  } else {
    notes.push(
      "GitHub token not found. Hosted cursorAccount may still work after deploy; locally run `gh auth login` or set GITHUB_TOKEN.",
    );
  }

  return {
    found,
    cursorAuthReady,
    githubAuthReady,
    overlay: {
      rabbitKeyPresent: Boolean(process.env.CODERABBIT_API_KEY?.trim()),
      codacyKeyPresent: Boolean(
        process.env.CODACY_API_TOKEN?.trim() ||
          process.env.CODACY_API_KEY?.trim(),
      ),
    },
    runtimeConfigPath,
    notes,
  };
}

export async function probeHttp(
  url: string,
  headers?: Record<string, string>,
): Promise<{ ok: boolean; status?: number; error?: string }> {
  try {
    const res = await fetch(url, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(8_000),
    });
    return { ok: res.status < 500, status: res.status };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function probeGitHub(): Promise<{
  ok: boolean;
  login?: string;
  error?: string;
}> {
  const token =
    process.env.GITHUB_TOKEN?.trim() || process.env.GH_TOKEN?.trim();
  if (!token) {
    return { ok: false, error: "No GITHUB_TOKEN/GH_TOKEN after autoload" };
  }
  try {
    const res = await fetch("https://api.github.com/user", {
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/vnd.github+json",
        "user-agent": "repo-governor-autodiscover",
      },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) {
      return { ok: false, error: `GitHub HTTP ${res.status}` };
    }
    const body = (await res.json()) as { login?: string };
    return { ok: true, login: body.login };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/** List dotenv/vault paths that exist (for diagnostics). */
export function listDiscoverableConfigFiles(): string[] {
  const paths = [...candidateDotEnvPaths(), ...candidateVaultPaths()];
  return paths.filter((p) => existsSync(p));
}

/** Ensure .env.local exists with placeholders only when missing (no secrets). */
export function ensureEnvLocalTemplate(): { path: string; created: boolean } {
  const path = join(PROJECT_ROOT, ".env.local");
  if (existsSync(path)) {
    return { path, created: false };
  }
  const template = `# Auto-created template — fill via secret store or agent-sdk login.
# Do not commit real values. This file is gitignored.

# Cursor model router (covers Grok, Claude, Codex, Rabbit, Codacy subagents)
# CURSOR_API_KEY=
# CURSOR_API_KEY_FILE=
# CURSOR_SERVICE_ACCOUNT_KEY=

# GitHub (optional if gh auth / hosted cursorAccount)
# GITHUB_TOKEN=

# Optional native overlays (not required — Cursor-model fallback is default)
# CODERABBIT_API_KEY=
# CODACY_API_TOKEN=
`;
  writeFileSync(path, template);
  return { path, created: true };
}
