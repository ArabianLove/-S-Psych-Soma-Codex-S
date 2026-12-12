import { defineEval } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke"],
  description:
    "Queues a pending mutation in the human-approval registry without writing to GitHub.",
  async test(t) {
    await t.send(
      'Proponei una mutazione pending: kind close_issue, reason "smoke test cancello umano", payload repo "-S-Psych-Soma-Codex-S" number 1. Non eseguire su GitHub.',
    );
    t.succeeded();
    t.calledTool("propose_repo_mutation");
  },
});
