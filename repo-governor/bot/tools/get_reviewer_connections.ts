import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  buildTaskInvocations,
  listReviewerConnections,
  reviewerConnectionStatus,
} from "../lib/reviewer-connections.js";
import {
  getPipeline,
  resolveReviewers,
  DEFAULT_REVIEW_CHOICES,
} from "../lib/review-pipeline.js";

export default defineTool({
  description: prompt`
    Explain and inspect how repo-governor connects to review instances
    (Grok, Claude, Codex, Rabbit Code, Codacy): unified task→subagent
    path, Cursor model routing, optional external env overlays, and
    ready-to-send task prompts for the current (or default) roster.
  `,
  effect: "read",
  inputSchema: z.object({
    fullName: z.string().min(3).max(200).optional(),
    prNumber: z.number().int().positive().optional(),
  }),
  async execute(input, ctx) {
    const status = reviewerConnectionStatus();
    const catalog = listReviewerConnections().map((c) => ({
      choice: c.choice,
      subagentId: c.subagentId,
      engine: c.engine,
      modelId: c.modelId,
      kind: c.kind,
      invoke: c.invoke,
      cursorAuth: c.cursorAuth,
      externalOverlay: c.externalOverlay ?? null,
      inSilentDefault: c.inSilentDefault,
    }));

    let rosterSource: "pipeline" | "silent_default" = "silent_default";
    let reviewers = resolveReviewers(null, DEFAULT_REVIEW_CHOICES);
    let fullName = input.fullName ?? null;
    let prNumber = input.prNumber ?? null;

    if (input.fullName && input.prNumber !== undefined) {
      const pipe = await getPipeline(
        ctx.host.kv,
        input.fullName,
        input.prNumber,
      );
      if (pipe) {
        rosterSource = "pipeline";
        reviewers = pipe.reviewers;
        fullName = pipe.fullName;
        prNumber = pipe.prNumber;
      }
    }

    const taskInvocations = buildTaskInvocations(reviewers, {
      fullName: fullName ?? "ArabianLove/<repo>",
      prNumber: prNumber ?? 0,
    });

    return {
      ok: true as const,
      mechanism: status.unifiedCallPath,
      defaultRoster: status.defaultRoster,
      claudeSonnetNote: status.claudeSonnetNote,
      composerSwap: status.composerSwap,
      githubAuth: status.githubAuth,
      setupSteps: status.setupSteps,
      connectionStatus: status.connections,
      catalog,
      rosterSource,
      taskInvocations,
      howToCallInChat:
        "Per ogni entry in taskInvocations: usa il tool built-in `task` con subagent=entry.subagent e il taskPrompt; poi `record_ai_review` con lo stesso reviewerId.",
    };
  },
});
