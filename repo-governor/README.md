# repo-governor

Agente Agent SDK **supervisore** (non scrive codice applicativo): governa
tutti i repository GitHub **ArabianLove**, fa passare ogni PR da **tre
revisioni AI distinte** (Grok / Claude / Composer) prima del merge umano,
e spiega Git, GitHub e Bitbucket (“bucket”).

### Tre revisori (motori distinti)

| Slot | Istanza | Motore | Modello |
| --- | --- | --- | --- |
| 1 | `reviewer-codex` | Codex (OpenAI) | `gpt-5.4` |
| 2 | `reviewer-grok` | Grok (xAI) | `grok-4.7` |
| 3 | `reviewer-claude` | Claude **Opus** | `claude-4.5-opus` |

Se Claude ha scritto la PR, lo slot 3 usa `reviewer-composer` (`composer-2.5`).
Opus (non Sonnet) è il default sullo slot Claude per più profondità di review;
Sonnet resta configurabile.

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
| `bot/tools/list_account_repos.ts` | Discovery live (read) |
| `bot/tools/get_repo_snapshot.ts` | Snapshot PR/issue/branch (read) |
| `bot/tools/propose_repo_mutation.ts` | Mette in coda una scrittura |
| `bot/tools/execute_repo_mutation.ts` | Scrive su GitHub solo dopo Approve |
| `bot/tools/list_pending_approvals.ts` | Registro azioni in attesa |
| `bot/tools/cancel_pending_approval.ts` | Annulla proposta pending |
| `bot/tools/record_governance_action.ts` | Note locali di governance |
| `bot/skills/explain-platforms.md` | Git vs GitHub vs Bitbucket |
| `bot/skills/govern-repos.md` | Flussi multi-repo + cancello umano |

### Cancello umano

Le letture sono libere. Ogni mutazione GitHub: `propose` → Approve umano →
`execute` (`needsApproval: true`).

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
