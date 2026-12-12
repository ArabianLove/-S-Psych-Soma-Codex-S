import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  name: "repo-governor",
  description:
    "Supervisor only (does not write app code): governs ALL user repos on GitHub, local Git, and Bitbucket; AI reviews default to 3 (Grok, Claude Opus, Codex), variable 0–5 with optional Rabbit Code/Codacy; human Approve for writes; explains platforms.",
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
});
