import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "Second of three PR reviewers (Claude instance). Use after mark_pr_ready. Focus on design clarity, edge cases, API contracts. Return approve or request_changes. Never write code.",
  model: {
    id: "claude-4.5-sonnet",
    params: [{ id: "reasoning_effort", value: "high" }],
  },
});
