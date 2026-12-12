import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  ensureEnvLocalTemplate,
  listDiscoverableConfigFiles,
} from "../lib/credential-autoload.js";
import { probeAllReviewInstances } from "../lib/probe-reviewers.js";

export default defineTool({
  description: prompt`
    Automatically discover credentials (env, .env/.env.local, vault JSON,
    gh auth, CURSOR_API_KEY_FILE) for review connections, load them into
    the process without printing secrets, write a non-secret runtime
    config, and probe reachability for Grok, Claude, Codex, Rabbit Code,
    and Codacy. Call at session start or when the user asks to wire
    reviewers. Never ask the user to paste API keys in chat.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    ensureTemplate: z
      .boolean()
      .optional()
      .describe("If true, create gitignored .env.local template when missing."),
  }),
  async execute(input) {
    const template = input.ensureTemplate
      ? ensureEnvLocalTemplate()
      : { path: null as string | null, created: false };

    const report = await probeAllReviewInstances();

    return {
      ok: true as const,
      automated: {
        scannedEnv: true,
        scannedDotEnvAndVault: true,
        importedGhTokenIfAvailable: true,
        wroteRuntimeConfig: report.autoload.runtimeConfigPath,
        envLocalTemplate: template,
        discoverableConfigFiles: listDiscoverableConfigFiles(),
        noSecretsInResponse: true,
      },
      cursorAuthReady: report.autoload.cursorAuthReady,
      github: {
        authReady: report.autoload.githubAuthReady,
        probeOk: report.github.ok,
        login: report.github.login ?? null,
        error: report.github.error ?? null,
      },
      overlays: report.autoload.overlay,
      credentialPresence: report.autoload.found
        .filter((f) => f.present)
        .map((f) => ({
          name: f.name,
          source: f.source,
          sourcePath: f.sourcePath ?? null,
        })),
      instances: report.instances,
      allDefaultReachable: report.allDefaultReachable,
      allPoolReachable: report.allPoolReachable,
      notes: report.autoload.notes,
      manualRemaining: report.manualRemaining,
      nextStep:
        report.manualRemaining.length === 0
          ? "All review instances callable via task→subagent. Use mark_pr_ready (default 3 or user policy)."
          : "Complete manualRemaining offline (login/secret store), then re-run this tool. Do not paste keys in chat.",
    };
  },
});
