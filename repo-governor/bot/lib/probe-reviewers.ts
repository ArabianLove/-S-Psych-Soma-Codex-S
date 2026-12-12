/**
 * Reachability probes for each review instance after credential autoload.
 */

import {
  autoloadCredentials,
  probeGitHub,
  probeHttp,
} from "./credential-autoload.js";
import {
  DEFAULT_REVIEW_CHOICES,
  type ReviewerChoice,
  REVIEWER_CHOICES,
} from "./review-pipeline.js";
import { connectionForChoice } from "./reviewer-connections.js";

export type InstanceProbe = {
  choice: ReviewerChoice;
  subagentId: string;
  modelId: string;
  path: "cursor_model" | "cursor_model+external_overlay";
  reachable: boolean;
  detail: string;
  inSilentDefault: boolean;
};

export async function probeAllReviewInstances(): Promise<{
  autoload: ReturnType<typeof autoloadCredentials>;
  github: Awaited<ReturnType<typeof probeGitHub>>;
  instances: InstanceProbe[];
  allDefaultReachable: boolean;
  allPoolReachable: boolean;
  manualRemaining: string[];
}> {
  const autoload = autoloadCredentials();
  const github = await probeGitHub();

  const instances: InstanceProbe[] = [];
  for (const choice of REVIEWER_CHOICES) {
    const conn = connectionForChoice(choice);
    const inSilentDefault = (
      DEFAULT_REVIEW_CHOICES as readonly string[]
    ).includes(choice);

    if (!autoload.cursorAuthReady) {
      instances.push({
        choice,
        subagentId: conn.subagentId,
        modelId: conn.modelId,
        path: "cursor_model",
        reachable: false,
        detail:
          "Cursor model router not authenticated — subagent task() cannot run model turns until login/key is available.",
        inSilentDefault,
      });
      continue;
    }

    // Unified path: Cursor auth ⇒ all model-backed instances are callable.
    let reachable = true;
    let detail = `Cursor model path ready → task(${conn.subagentId}) with model ${conn.modelId}.`;
    let path: InstanceProbe["path"] = "cursor_model";

    if (choice === "rabbit" && autoload.overlay.rabbitKeyPresent) {
      path = "cursor_model+external_overlay";
      const probe = await probeHttp("https://api.github.com/zen");
      detail += probe.ok
        ? " CODERABBIT_API_KEY present; GitHub reachable for check-run overlay."
        : ` CODERABBIT_API_KEY present; GitHub probe: ${probe.error ?? probe.status}`;
    }
    if (choice === "codacy" && autoload.overlay.codacyKeyPresent) {
      path = "cursor_model+external_overlay";
      const token =
        process.env.CODACY_API_TOKEN?.trim() ||
        process.env.CODACY_API_KEY?.trim() ||
        "";
      const probe = await probeHttp("https://api.codacy.com/api/v3/user", {
        "api-token": token,
        Accept: "application/json",
      });
      if (probe.ok) {
        detail += " Codacy API overlay reachable.";
      } else {
        detail += ` Codacy overlay probe failed (${probe.error ?? probe.status}); Cursor-model fallback still usable.`;
        // Keep reachable true — unified path still works.
      }
    }

    instances.push({
      choice,
      subagentId: conn.subagentId,
      modelId: conn.modelId,
      path,
      reachable,
      detail,
      inSilentDefault,
    });
  }

  const manualRemaining: string[] = [];
  if (!autoload.cursorAuthReady) {
    manualRemaining.push(
      "One-time Cursor auth: run `npx @grok/agent-sdk login` OR place CURSOR_API_KEY / CURSOR_API_KEY_FILE / CURSOR_SERVICE_ACCOUNT_KEY in env, .env.local, or a vault JSON (never paste in chat).",
    );
  }
  if (!github.ok && !autoload.githubAuthReady) {
    manualRemaining.push(
      "Optional for local GitHub tools: `gh auth login` or GITHUB_TOKEN. Hosted deploy can use cursorAccount instead.",
    );
  }

  const allDefaultReachable = instances
    .filter((i) => i.inSilentDefault)
    .every((i) => i.reachable);
  const allPoolReachable = instances.every((i) => i.reachable);

  return {
    autoload,
    github,
    instances,
    allDefaultReachable,
    allPoolReachable,
    manualRemaining,
  };
}
