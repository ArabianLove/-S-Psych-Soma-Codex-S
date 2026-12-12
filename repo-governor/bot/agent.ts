import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  name: "repo-governor",
  description:
    "Supervisor only: governs GitHub+Bitbucket+local Git with ten fixed defaults (reviews, merge Approve any author, multi-platform, branch protection, no secrets, audit log, branch auto-sync, proactive alerts, health snapshots, force-push/tag protection); user may override turn-by-turn.",
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
});
