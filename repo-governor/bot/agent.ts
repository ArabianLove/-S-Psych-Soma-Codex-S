import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  name: "repo-governor",
  description:
    "Conversational governor for every GitHub repository under ArabianLove, plus plain-language explanations of Git, GitHub, and Bitbucket. Runs on Cursor and GitHub.",
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
});
