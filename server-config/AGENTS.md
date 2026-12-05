# ServerConfig

Agent SDK project (`@grok/agent-sdk`). For coding agents editing this
project. The served prompt is `bot/instructions.md`.

## Loop

```bash
npx @grok/agent-sdk validate --dir .
npx @grok/agent-sdk info --dir . --json
npx @grok/agent-sdk run --dir . --message "..."
npx @grok/agent-sdk eval --dir .
npm run check
```

Run the CLI under Node, never Bun.

## Layout

- `bot/instructions.md` — always-on prompt (Italian, non-technical)
- `bot/tools/*.ts` — one tool per file (status, costs, alerts, backup, …)
- `bot/skills/` — configure / maintain / advise / security / legal
- `bot/schedules/` — daily health + weekly backup/security
- `bot/mcp-connections/account.ts` — Cursor account MCP (Google Drive)
- `evals/` — filesystem evals (`evals.config.ts` required)

## Do not

- Put secrets or Drive tokens in the repo
- Grow host TypeScript for reply composition — keep that in instructions/skills
- Point `serve` at a parent folder during bring-up
