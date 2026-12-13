/**
 * Unified connection layer for review instances.
 *
 * How repo-governor calls reviewers
 * ---------------------------------
 * There is one call path for every engine:
 *
 *   mark_pr_ready → (parent) task(subagentId, prompt) → record_ai_review
 *
 * Subagents live under bot/subagents/<id>/. Each sets `model.id`.
 * Agent SDK / Cursor routes that model through the signed-in Cursor
 * account (local: `agent-sdk login`; hosted: deployment identity).
 * You do NOT put OpenAI / xAI / Anthropic / Google API keys in this
 * project for the default path — Cursor supplies the model bridge.
 *
 * Rabbit Code & Codacy
 * --------------------
 * Default runtime = same Cursor-model subagent path (style adapters),
 * so they are callable like the other three without extra keys.
 * Optional native overlays (GitHub App / Codacy API) can be enabled
 * with env vars below; when present, get_reviewer_connections reports
 * them as ready for signal collection via GitHub checks / HTTP.
 */

import {
  DEFAULT_REVIEW_CHOICES,
  type ReviewerChoice,
  type ReviewerConfig,
  type ReviewerId,
  REVIEWER_CHOICES,
  REVIEWER_CLAUDE,
  REVIEWER_CODACY,
  REVIEWER_CODEX,
  REVIEWER_COMPOSER_ALT,
  REVIEWER_GROK,
  REVIEWER_RABBIT,
} from "./review-pipeline.js";

export type ConnectionKind = "cursor_model" | "external_overlay";

export type ReviewerConnection = {
  choice: ReviewerChoice;
  subagentId: ReviewerId;
  label: string;
  engine: string;
  /** Cursor model id used by the subagent (unified call path). */
  modelId: string;
  /** Always cursor_model for the callable path. */
  kind: ConnectionKind;
  /** How the parent invokes this instance. */
  invoke: {
    tool: "task";
    subagent: ReviewerId;
    then: "record_ai_review";
  };
  /** Credentials for the unified Cursor-model path. */
  cursorAuth: {
    local: "npx @grok/agent-sdk login (Cursor API key on this host)";
    hosted: "Cursor deployment identity after agent-sdk deploy";
    envHint: "No per-provider API keys required for model routing";
  };
  /** Optional native product overlay (does not replace the subagent). */
  externalOverlay?: {
    product: string;
    envVars: string[];
    endpoint?: string;
    notes: string;
  };
  inSilentDefault: boolean;
};

const BY_CHOICE: Record<ReviewerChoice, ReviewerConfig> = {
  grok: REVIEWER_GROK,
  claude: REVIEWER_CLAUDE,
  codex: REVIEWER_CODEX,
  rabbit: REVIEWER_RABBIT,
  codacy: REVIEWER_CODACY,
};

function envPresent(name: string): boolean {
  const v = process.env[name];
  return Boolean(v && v.trim().length > 0);
}

export function connectionForChoice(
  choice: ReviewerChoice,
): ReviewerConnection {
  const cfg = BY_CHOICE[choice];
  const base: ReviewerConnection = {
    choice,
    subagentId: cfg.id,
    label: cfg.label,
    engine: cfg.engine,
    modelId: cfg.modelId,
    kind: "cursor_model",
    invoke: {
      tool: "task",
      subagent: cfg.id,
      then: "record_ai_review",
    },
    cursorAuth: {
      local: "npx @grok/agent-sdk login (Cursor API key on this host)",
      hosted: "Cursor deployment identity after agent-sdk deploy",
      envHint: "No per-provider API keys required for model routing",
    },
    inSilentDefault: (DEFAULT_REVIEW_CHOICES as readonly string[]).includes(
      choice,
    ),
  };

  if (choice === "rabbit") {
    base.externalOverlay = {
      product: "CodeRabbit / Rabbit Code GitHub App",
      envVars: ["CODERABBIT_API_KEY"],
      endpoint: "https://api.coderabbit.ai (optional; product-specific)",
      notes:
        "Optional. Without this key the governor still calls reviewer-rabbit via Cursor model gemini-3.1-pro. With GitHub App installed, PR check runs can be read through the existing GitHub octokit (cursorAccount / GITHUB_TOKEN).",
    };
  }
  if (choice === "codacy") {
    base.externalOverlay = {
      product: "Codacy API",
      envVars: ["CODACY_API_TOKEN", "CODACY_PROVIDER?"],
      endpoint: "https://api.codacy.com/api/v3",
      notes:
        "Optional. Without the token the governor still calls reviewer-codacy via Cursor model gpt-5.4-mini. Token enables direct quality-gate fetches if you add a collector later.",
    };
  }
  return base;
}

export function listReviewerConnections(): ReviewerConnection[] {
  return REVIEWER_CHOICES.map(connectionForChoice);
}

export type ConnectionStatus = {
  choice: ReviewerChoice;
  subagentId: ReviewerId;
  modelId: string;
  callableViaTask: true;
  cursorModelPathReady: "requires_agent_sdk_login_or_hosted_deploy";
  externalOverlayConfigured: boolean | "n/a";
  missingEnv: string[];
};

export function reviewerConnectionStatus(): {
  unifiedCallPath: string;
  defaultRoster: readonly ReviewerChoice[];
  claudeSonnetNote: string;
  composerSwap: string;
  githubAuth: string;
  connections: ConnectionStatus[];
  setupSteps: string[];
} {
  const connections = listReviewerConnections().map((c) => {
    const missing: string[] = [];
    let external: boolean | "n/a" = "n/a";
    if (c.externalOverlay) {
      const required = c.externalOverlay.envVars.filter(
        (n) => !n.endsWith("?"),
      );
      for (const name of required) {
        if (!envPresent(name)) {
          missing.push(name);
        }
      }
      external = missing.length === 0;
    }
    return {
      choice: c.choice,
      subagentId: c.subagentId,
      modelId: c.modelId,
      callableViaTask: true as const,
      cursorModelPathReady:
        "requires_agent_sdk_login_or_hosted_deploy" as const,
      externalOverlayConfigured: external,
      missingEnv: missing,
    };
  });

  return {
    unifiedCallPath:
      "Parent uses built-in tool `task` → bot/subagents/<id> (model.id) → then tool `record_ai_review`. One interface for all five engines.",
    defaultRoster: DEFAULT_REVIEW_CHOICES,
    claudeSonnetNote:
      "Claude slot defaults to Opus (claude-4.5-opus). For Sonnet, set REVIEWER_CLAUDE.modelId and bot/subagents/reviewer-claude/agent.ts model.id to claude-4.5-sonnet — no extra API key.",
    composerSwap: `If Claude coded the PR, roster uses ${REVIEWER_COMPOSER_ALT.id} (${REVIEWER_COMPOSER_ALT.modelId}) instead of reviewer-claude.`,
    githubAuth:
      "GitHub reads/writes: hosted cursorAccount connection, or local GITHUB_TOKEN / gh auth. Unrelated to LLM provider keys.",
    connections,
    setupSteps: [
      "1. cd repo-governor && npm install",
      "2. npx @grok/agent-sdk login   # Cursor credential → model routing for all subagents",
      "3. Optional GitHub: export GITHUB_TOKEN=… or gh auth login",
      "4. Optional overlays: CODACY_API_TOKEN, CODERABBIT_API_KEY (not required to call the five subagents)",
      "5. npx @grok/agent-sdk dev  → playground; governor task()s rostered reviewers",
      "6. Hosted: agent-sdk deploy / cursor-agent-sdk-deploy_agent (models + GitHub via Cursor identity)",
    ],
  };
}

/** Build the exact task prompts the parent should send per rostered reviewer. */
export function buildTaskInvocations(
  reviewers: readonly ReviewerConfig[],
  meta: { fullName: string; prNumber: number; headSha?: string | null },
): Array<{
  subagent: ReviewerId;
  choice: ReviewerChoice;
  modelId: string;
  taskPrompt: string;
  recordReviewerId: ReviewerId;
}> {
  return reviewers.map((r) => ({
    subagent: r.id,
    choice: r.choice,
    modelId: r.modelId,
    recordReviewerId: r.id,
    taskPrompt: [
      `Review PR ${meta.fullName}#${meta.prNumber}`,
      meta.headSha ? `headSha=${meta.headSha}` : null,
      `You are ${r.label} (${r.engine}, model ${r.modelId}).`,
      `Focus: ${r.focus}.`,
      `Do not write application code.`,
      `Return verdict approve|request_changes|comment, summary, findings[].`,
      `Parent will call record_ai_review with reviewerId="${r.id}".`,
    ]
      .filter(Boolean)
      .join("\n"),
  }));
}
