import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "Second of three PR reviewers — Grok / xAI engine (grok-4.7). Independent of Codex and Claude. Focus on logic bugs and regressions. Never write application code.",
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
});
