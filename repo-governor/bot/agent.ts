import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  name: "repo-governor",
  description:
    "Supervisor only: governs GitHub+Bitbucket+local Git with sixteen fixed defaults (reviews through host hardening, plus Rule 16 default review scope); user may override turn-by-turn.",
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
});
