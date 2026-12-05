import { defineEval } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke"],
  description: "ServerConfig confronta le opzioni di deploy e registra il piano.",
  async test(t) {
    await t.send(
      [
        "Sono un utente non tecnico. Prima di configurare, confronta Hetzner",
        "Helsinki e acquisto hardware per 64 GB di RAM. Chiama",
        "compare_deployment_options con preferRamGb 64, poi record_plan con",
        'goal "scegliere dove mettere il server" e uno step. Poi fermati.',
      ].join(" "),
    );
    t.succeeded();
    t.calledTool("compare_deployment_options");
    t.calledTool("record_plan");
  },
});
