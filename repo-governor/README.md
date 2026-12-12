# repo-governor

Agente Agent SDK che **governa conversazionalmente tutti i repository**
dell’account GitHub **ArabianLove** (lista dinamica, nessun nome hardcodato)
e spiega in parole semplici Git, GitHub e Bitbucket (“bucket”).

## Come chiamarlo (punto di ingresso)

Tre modi concreti, dal più semplice:

### 1. Playground locale (Cursor / browser)

```bash
cd repo-governor
npm install
npx @grok/agent-sdk login
npx @grok/agent-sdk dev
```

Apri **http://127.0.0.1:3000/playground** e scrivi in chat (es. «elenca i miei repo»).

### 2. Un messaggio da terminale

```bash
cd repo-governor
npx @grok/agent-sdk run --dir . --message "Elenca i repository ArabianLove"
```

### 3. Dopo il deploy su Cursor

Dopo `cursor-agent-sdk-deploy_agent` (o `agent-sdk deploy`), apri il
**playgroundUrl** restituito dal deploy e parla lì. Su GitHub puoi anche
menzionare `@repo-governor` in un commento PR/issue sui repo in watch.

HTTP (solo se servi tu l’agente): `POST /v1/chat` sul processo `dev`/`serve`.

## Layout

| Path | Role |
| --- | --- |
| `bot/channels/github.ts` | Wake GitHub con `cursorAccount: true` (scope al deploy) |
| `bot/tools/list_account_repos.ts` | Discovery live di tutti i repo |
| `bot/tools/get_repo_snapshot.ts` | Snapshot PR/issue/branch |
| `bot/tools/record_governance_action.ts` | Decisioni di governance |
| `bot/skills/explain-platforms.md` | Git vs GitHub vs Bitbucket |
| `bot/skills/govern-repos.md` | Flussi multi-repo |

## Deploy note

Il canale eventi GitHub non elenca i repo nel sorgente. Al deploy passa la
lista attuale (fino a ~50) come `repositories: ["github.com/ArabianLove/…", …]`.
In chat i tool scoprono comunque **tutti** i repo accessibili dell’account.

## Checks

```bash
npx @grok/agent-sdk validate --dir .
npx tsc --noEmit -p .
npx @grok/agent-sdk tool call record_governance_action --dir . --input '{"action":"smoke","summary":"ok"}'
```
