import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  DEFAULT_REVIEW_CHOICES,
  listAvailableReviewers,
} from "../lib/review-pipeline.js";

export default defineTool({
  description: prompt`
    List the five selectable AI review engines and the silent default.
    Default when the user says nothing: exact 3 — Grok, Claude Opus, Codex.
    If the user sets none / exact N / max N (or names engines), follow
    that without exceeding their ceiling.
  `,
  effect: "read",
  inputSchema: z.object({}),
  async execute() {
    return {
      ok: true as const,
      poolSize: 5,
      silentDefault: {
        mode: "exact" as const,
        limit: 3,
        reviewers: [...DEFAULT_REVIEW_CHOICES],
        note: "Applies only when the user gives no review instruction.",
      },
      policyModes: [
        "none (0 reviews)",
        "exact N (must name exactly N engines)",
        "max N (name 1–N engines; never exceed N)",
      ],
      pool: listAvailableReviewers(),
      askUserWhenUnclear:
        "Se non hai detto nulla: uso il default 3 (Grok, Claude Opus, Codex). Altrimenti: nessuna, esattamente N, o massimo N (fino a 5), e quali motori; Rabbit/Codacy solo se li nomini.",
    };
  },
});
