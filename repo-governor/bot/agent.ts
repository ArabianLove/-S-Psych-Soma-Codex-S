import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  name: "repo-governor",
  description:
    "Supervisor only (does not write app code): governs all ArabianLove GitHub repos, runs a triple AI review pipeline (Codex, Grok, Claude Opus) before human merge, and explains Git/GitHub/Bitbucket.",
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
});
