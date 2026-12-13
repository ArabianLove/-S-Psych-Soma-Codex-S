import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "Optional Codacy-style quality-gate reviewer. Enable only when includeCodacy is set on mark_pr_ready. Never replaces Codex, Grok, or Claude. Never write application code.",
  model: {
    id: "gpt-5.4-mini",
    params: [{ id: "reasoning_effort", value: "high" }],
  },
});
