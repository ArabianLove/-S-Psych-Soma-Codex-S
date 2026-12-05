import { defineConnection } from "@grok/agent-sdk/connections";

// Connector Cursor account: Google Drive (e altri già autorizzati nel dashboard).
// L'operatore collega Drive da Deployed Agents / MCP account; nessun token in repo.
export default defineConnection({
  cursorAccount: true,
  servers: ["Google Drive"],
  advertiseTools: true,
});
