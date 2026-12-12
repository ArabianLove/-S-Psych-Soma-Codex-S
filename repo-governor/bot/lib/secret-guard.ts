/**
 * Lightweight plaintext-secret heuristics for Rule 5.
 * Never logs matched secret values — only pattern labels.
 */

const PATTERNS: { id: string; re: RegExp }[] = [
  { id: "aws_access_key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { id: "github_pat", re: /\bghp_[A-Za-z0-9]{20,}\b/ },
  { id: "github_fine_grained", re: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/ },
  { id: "openai_key", re: /\bsk-[A-Za-z0-9]{20,}\b/ },
  { id: "slack_token", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { id: "private_key_block", re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  {
    id: "generic_assignment",
    re: /\b(?:api[_-]?key|secret|password|token|private[_-]?key)\s*[=:]\s*['"][^'"]{8,}['"]/i,
  },
];

export function findPlaintextSecretHits(
  text: string | undefined | null,
): string[] {
  if (!text) {
    return [];
  }
  const hits: string[] = [];
  for (const p of PATTERNS) {
    if (p.re.test(text)) {
      hits.push(p.id);
    }
  }
  return hits;
}

export function assertNoPlaintextSecrets(
  parts: Array<string | undefined | null>,
): { ok: true } | { ok: false; error: string; hits: string[] } {
  const hits = new Set<string>();
  for (const part of parts) {
    for (const h of findPlaintextSecretHits(part)) {
      hits.add(h);
    }
  }
  if (hits.size === 0) {
    return { ok: true };
  }
  return {
    ok: false,
    hits: [...hits],
    error: `Rule 5 (no plaintext secrets): refusing content that looks like secrets (${[...hits].join(", ")}). Use env/secret store — never commit cleartext keys.`,
  };
}
