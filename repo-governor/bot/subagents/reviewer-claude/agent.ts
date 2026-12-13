import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "Third of three PR reviewers — Claude Opus / Anthropic (claude-4.5-opus). Deeper analysis than Sonnet. Skip when Claude wrote the PR (use reviewer-composer). Never write application code.",
  model: {
    id: "claude-4.5-opus",
    params: [{ id: "reasoning_effort", value: "high" }],
  },
});
