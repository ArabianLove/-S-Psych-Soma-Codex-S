import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  name: "reviewer-codacy",
  description:
    "Optional Codacy-style reviewer. Enable only when codacy is listed in mark_pr_ready reviewers. Rule 16: bugs/security/functioning by default. Never replaces Codex, Grok, or Claude. Never write application code.",
  model: {
    id: "gpt-5.4-mini",
  },
});
