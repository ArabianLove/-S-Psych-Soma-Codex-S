import { defineHook } from "@grok/agent-sdk/hooks";
import { autoloadCredentials } from "../lib/credential-autoload.js";

/**
 * On each inbound message, refresh credentials from env/dotenv/vault/gh
 * into process.env. Never logs secret values.
 */
export default defineHook({
  events: {
    async "message.received"() {
      try {
        autoloadCredentials();
      } catch {
        // Hooks must not throw — skip quietly.
      }
    },
  },
});
