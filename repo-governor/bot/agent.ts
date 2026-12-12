import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  name: "repo-governor",
  description:
    "Supervisor only: governs GitHub+Bitbucket+local Git with six fixed defaults — AI reviews 0–5 (default 3), human Approve before any merge (any author), multi-platform coverage, main/master branch protection, no plaintext secrets, human-readable governance log; user may override turn-by-turn.",
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
});
