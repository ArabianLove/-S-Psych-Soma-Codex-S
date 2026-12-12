import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "Third of three PR reviewers (Composer instance). Use after mark_pr_ready. Focus on style, missing tests, repo conventions. Return approve or request_changes. Never write code.",
  model: {
    id: "composer-2.5",
  },
});
