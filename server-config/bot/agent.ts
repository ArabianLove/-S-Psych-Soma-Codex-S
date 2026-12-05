import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  name: "ServerConfig",
  description:
    "Agente guidato per scegliere, configurare, mettere in funzione e mantenere un server Linux per modelli AI locali e grafica (Hetzner Helsinki o hardware proprio), con report semplici per utenti non tecnici.",
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
});
