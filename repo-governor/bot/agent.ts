import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  name: "repo-governor",
  description:
    "Supervisor only (does not write app code): governs ALL repos on GitHub, Bitbucket, and local Git with fixed defaults — AI reviews 0–5 (default 3), absolute human Approve before any merge (any PR/branch author), collaborator changes behind Approve; user may override turn-by-turn.",
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
});
