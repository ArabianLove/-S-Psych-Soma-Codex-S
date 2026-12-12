import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "Alternate third PR reviewer — Composer (composer-2.5). Used only when Claude wrote the PR, so Claude does not review their own code. Never write application code.",
  model: {
    id: "composer-2.5",
  },
});
