import { defineConnection } from "@grok/agent-sdk/connections";

// Cursor account MCP connectors (GitHub and others linked in the dashboard).
// No tokens in the repo — connect from Deployed Agents / Cursor settings.
export default defineConnection({
  cursorAccount: true,
  advertiseTools: true,
});
