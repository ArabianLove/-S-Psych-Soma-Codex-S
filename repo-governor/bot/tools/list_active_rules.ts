import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  ACTIVE_RULES_CATALOG,
  formatActiveRulesForChat,
} from "../lib/governance-defaults.js";

/**
 * Alias-friendly tool for "quali regole hai" — same catalog as
 * get_governance_defaults, optimized for chat paste.
 */
export default defineTool({
  description: prompt`
    Elenco completo delle regole fisse attive (nome + descrizione breve).
    Usalo quando l'umano chiede "quali regole hai" / "che regole hai" /
    "elenco regole", oppure come riepilogo proattivo prima di applicare
    un'istruzione. Incolla chatList in chat così non deve ricordarle.
  `,
  effect: "read",
  inputSchema: z.object({}),
  async execute() {
    return {
      ok: true as const,
      count: ACTIVE_RULES_CATALOG.length,
      chatList: formatActiveRulesForChat(),
      rules: ACTIVE_RULES_CATALOG.map((r) => ({
        number: r.number,
        name: r.name,
        shortDescription: r.shortDescription,
      })),
    };
  },
});
