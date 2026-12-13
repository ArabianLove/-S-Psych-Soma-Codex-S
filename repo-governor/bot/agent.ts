import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  name: "repo-governor",
  description:
    "Supervisor only: governs GitHub+Bitbucket+local Git with fifteen fixed defaults (reviews through tag protection, plus 90-day token rotation, access lockout, mandatory 2FA, access audit alerts, host hardening); user may override turn-by-turn.",
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
});
