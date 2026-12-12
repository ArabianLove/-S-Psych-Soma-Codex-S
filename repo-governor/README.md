# repo-governor

Agente Agent SDK **supervisore** (non scrive codice applicativo): governa
tutti i repository GitHub **ArabianLove**, orchestra revisioni AI variabili
prima del merge umano, e spiega Git, GitHub e Bitbucket (“bucket”).

### Revisioni AI (configurazione)

| | |
| --- | --- |
| **Default** (se l’utente non dice nulla) | **3**: Grok → Claude **Opus** → Codex |
| **Range** su istruzione esplicita | **0** (nessuna) … **5** |
| **Claude** | Opus di default; Sonnet solo se richiesto |
| **Extra** (mai di default) | Rabbit Code, Codacy — solo se attivati |
| **Se Claude ha scritto la PR** | lo slot Claude → Composer |

Il governatore **rispetta sempre** tetto e roster scelti dall’utente
(nessuna / exact N / max N). Non supera mai un massimo dichiarato.

### Cancello umano

Letture libere. Mutazioni GitHub: `propose` → Approve umano → `execute`
(`needsApproval: true`). Merge anche dopo Approve solo se la pipeline è
`ready_for_human_merge`.

## Come chiamarlo

### 1. Playground locale

```bash
cd repo-governor
npm install
npx @grok/agent-sdk login
npx @grok/agent-sdk dev
```

Apri **http://127.0.0.1:3000/playground**.

### 2. Terminale

```bash
cd repo-governor
npx @grok/agent-sdk run --dir . --message "Elenca i repository ArabianLove"
```

### 3. Dopo deploy Cursor

Playground URL del deployment; su GitHub `@repo-governor` sui repo in watch.

## Layout

| Path | Role |
| --- | --- |
| `bot/channels/github.ts` | Wake GitHub + reminder policy revisioni |
| `bot/tools/list_account_repos.ts` | Discovery live + paginazione |
| `bot/tools/list_available_reviewers.ts` | Pool + default 3 |
| `bot/tools/mark_pr_ready.ts` | Policy + roster (default o esplicito) |
| `bot/tools/execute_repo_mutation.ts` | Scritture solo dopo Approve |
| `bot/subagents/reviewer-*` | Grok, Claude, Codex, Rabbit, Codacy, Composer |

## Collegamento alle istanze di revisione

Interfaccia unificata (tutti e cinque i motori):

```text
mark_pr_ready  →  task(subagent)  →  record_ai_review
                      │
                      └─ bot/subagents/<id>/agent.ts  model.id
                         (Cursor model router)
```

| Istanza | Subagent | Model id (Cursor) | Chiavi provider nel repo? |
| --- | --- | --- | --- |
| Grok | `reviewer-grok` | `grok-4.7` | No |
| Claude Opus | `reviewer-claude` | `claude-4.5-opus` | No (Sonnet = cambia model id) |
| Codex | `reviewer-codex` | `gpt-5.4` | No |
| Rabbit Code | `reviewer-rabbit` | `gemini-3.1-pro` | No per il path unificato |
| Codacy | `reviewer-codacy` | `gpt-5.4-mini` | No per il path unificato |

**Da configurare**

1. `npx @grok/agent-sdk login` — credenziale Cursor (instrada tutti i model id).
2. GitHub: connessione account in hosting, oppure `GITHUB_TOKEN` / `gh auth`.
3. Opzionale overlay prodotti: `CODERABBIT_API_KEY`, `CODACY_API_TOKEN`
   (non obbligatori per `task` sui subagent).
4. Tool ispezione: `get_reviewer_connections`.

Dettaglio: [`CONNECTIONS.md`](CONNECTIONS.md).

## Deploy note

Eventi GitHub: passa fino a ~50 repo al deploy. In chat i tool coprono
tutto l’account. **Memory journal disabilitato** (niente leak cross-session).

## Checks

```bash
npx @grok/agent-sdk validate --dir .
npx tsc --noEmit -p .
npx @grok/agent-sdk tool call list_available_reviewers --dir . --input '{}'
npx @grok/agent-sdk tool call get_reviewer_connections --dir . --input '{}'
npx @grok/agent-sdk tool call record_governance_action --dir . --input '{"action":"smoke","summary":"ok"}'
```

