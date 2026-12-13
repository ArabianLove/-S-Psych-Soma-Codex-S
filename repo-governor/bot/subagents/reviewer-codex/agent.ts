import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "First of three PR reviewers — Codex / OpenAI engine (gpt-5.4). Independent of Grok and Claude. Focus on correctness and security. Never write application code.",
  model: {
    id: "gpt-5.4",
    params: [{ id: "reasoning_effort", value: "high" }],
  },
});
