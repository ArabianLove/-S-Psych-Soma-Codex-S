import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  name: "reviewer-rabbit",
  description:
    "Optional Rabbit Code reviewer. Enable only when rabbit is listed in mark_pr_ready reviewers. Rule 16: bugs/security/functioning by default. Never replaces Codex, Grok, or Claude. Never write application code.",
  model: {
    id: "gemini-3.1-pro",
  },
});
