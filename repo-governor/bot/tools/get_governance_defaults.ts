import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  ACTIVE_RULES_CATALOG,
  GOVERNANCE_DEFAULT_RULES,
  GOVERNANCE_DEFAULTS_PROMPT,
  GOVERNANCE_PLATFORMS,
  formatActiveRulesForChat,
} from "../lib/governance-defaults.js";

export default defineTool({
  description: prompt`
    List every active fixed governance/security rule right now: number,
    name, and short description — for the human in chat. Use when they
    ask "quali regole hai", "elenco regole", "cosa è attivo", or before
    applying a governance instruction (proactive summary). Prefer
    returning chatList so you can paste it verbatim.
  `,
  effect: "read",
  inputSchema: z.object({
    format: z
      .enum(["chat", "full"])
      .optional()
      .describe("chat = numbered name+blurb for the human; full = also raw rule objects."),
  }),
  async execute(input) {
    const chatList = formatActiveRulesForChat();
    const rulesCatalog = ACTIVE_RULES_CATALOG.map((r) => ({
      number: r.number,
      id: r.id,
      name: r.name,
      shortDescription: r.shortDescription,
    }));
    return {
      ok: true as const,
      count: rulesCatalog.length,
      platforms: [...GOVERNANCE_PLATFORMS],
      overridableByUser: true as const,
      chatList,
      rulesCatalog,
      howToPresent:
        "Paste chatList (or the rulesCatalog lines) into chat so the human sees every active rule without memorizing.",
      standingPrompt: GOVERNANCE_DEFAULTS_PROMPT,
      ...(input.format === "full"
        ? { rules: GOVERNANCE_DEFAULT_RULES }
        : {}),
      note: "Defaults apply until the user explicitly changes or suspends them for a turn.",
    };
  },
});
