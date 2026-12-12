import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { listBitbucketRepos } from "../lib/bitbucket-account.js";
import { FULL_PERIMETER_POLICY } from "../lib/platform-scope.js";
import { autoloadCredentials } from "../lib/credential-autoload.js";

export default defineTool({
  description: prompt`
    Discover ALL Bitbucket Cloud repositories visible to the user
    (full perimeter, role=member pagination). No fixed catalog. Uses
    autoloaded BITBUCKET_TOKEN (+ optional BITBUCKET_USERNAME).
  `,
  effect: "read",
  inputSchema: z.object({
    workspace: z.string().max(100).optional(),
    query: z.string().max(120).optional(),
    limit: z.number().int().min(1).max(500).optional(),
    offset: z.number().int().min(0).optional(),
  }),
  async execute(input) {
    autoloadCredentials();
    const result = await listBitbucketRepos({
      workspace: input.workspace,
      query: input.query,
      limit: input.limit,
      offset: input.offset,
    });
    if (result.error) {
      return {
        ok: false as const,
        ...FULL_PERIMETER_POLICY,
        platform: "bitbucket" as const,
        error: result.error,
        authMode: result.authMode,
      };
    }
    return {
      ok: true as const,
      ...FULL_PERIMETER_POLICY,
      ...result,
    };
  },
});
