import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  GOVERNANCE_DEFAULT_RULES,
  GOVERNANCE_DEFAULTS_PROMPT,
  GOVERNANCE_PLATFORMS,
} from "../lib/governance-defaults.js";

export default defineTool({
  description: prompt`
    Read the permanent default governance rules active on all platforms
    (GitHub, Bitbucket, local Git): AI reviews 0–5 (default 3), absolute
    human Approve before any merge, and collaborator changes behind Approve.
    User may override/suspend rules turn-by-turn via chat.
  `,
  effect: "read",
  inputSchema: z.object({}),
  async execute() {
    return {
      ok: true as const,
      platforms: [...GOVERNANCE_PLATFORMS],
      rules: GOVERNANCE_DEFAULT_RULES,
      standingPrompt: GOVERNANCE_DEFAULTS_PROMPT,
      overridableByUser: true as const,
      note: "Defaults apply until the user explicitly changes or suspends them for a turn.",
    };
  },
});
