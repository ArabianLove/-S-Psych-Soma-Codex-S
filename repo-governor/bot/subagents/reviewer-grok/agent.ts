import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "First of three PR reviewers (Grok instance). Use after mark_pr_ready. Focus on logic bugs, regressions, incomplete diffs. Return approve or request_changes with concrete findings. Never write code.",
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
});
