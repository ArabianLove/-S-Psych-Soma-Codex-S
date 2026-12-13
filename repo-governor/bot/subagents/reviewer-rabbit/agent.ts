import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "Optional Rabbit Code reviewer (CodeRabbit-style). Enable only when includeRabbit is set on mark_pr_ready. Never replaces Codex, Grok, or Claude. Never write application code.",
  model: {
    id: "gemini-3.1-pro",
    params: [{ id: "reasoning_effort", value: "high" }],
  },
});
