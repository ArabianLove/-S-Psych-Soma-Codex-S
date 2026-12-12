import { defineEval } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke"],
  description:
    "Records a whole-account governance note without assuming fixed repo names.",
  async test(t) {
    await t.send(
      'Registra un\'azione di governance: action "summarize-account", summary "Controllo iniziale di tutti i repository ArabianLove (lista dinamica).", senza nomi di repo fissi.',
    );
    t.succeeded();
    t.calledTool("record_governance_action");
  },
});
