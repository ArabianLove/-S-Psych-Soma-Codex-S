# Collegamento istanze di revisione (automatico)

## Meccanismo unificato

```text
auto_configure_review_connections
        ↓  (env / .env* / vault / gh / key file)
process.env + bot/config/reviewer-runtime.autogen.json
        ↓
mark_pr_ready → task(subagent) → record_ai_review
```

Niente endpoint provider da digitare a mano per il path di default.
Cursor instrada `grok-4.7`, `claude-4.5-opus`, `gpt-5.4`,
`gemini-3.1-pro`, `gpt-5.4-mini` dopo il login / la API key Cursor.

## Cosa è automatizzato

| Passo | Comportamento |
| --- | --- |
| Scan `process.env` | Sì |
| Scan `.env`, `.env.local`, `.env.development` (progetto e parent) | Sì |
| Scan vault JSON (`secrets.json`, `.vault/…`, `~/.config/repo-governor/…`) | Sì |
| `CURSOR_API_KEY_FILE` → carica il file in `CURSOR_API_KEY` | Sì |
| `gh auth token` → `GITHUB_TOKEN` | Sì |
| Hook `message.received` → ri-autoload | Sì |
| Probe raggiungibilità istanze (path Cursor + overlay opzionali) | Sì |
| Runtime config senza segreti | `bot/config/reviewer-runtime.autogen.json` |
| Template `.env.local` gitignored | Su richiesta (`ensureTemplate: true`) |

Rabbit Code e Codacy **funzionano senza** le loro API key: usano il
subagent Cursor-model. Se trovi `CODERABBIT_API_KEY` / `CODACY_API_TOKEN`
li attiva come overlay aggiuntivo.

## Cosa resta manuale (solo se manca)

1. **Auth Cursor (una tantum)** se non c’è già login / key / service account
   nell’ambiente o nei file sopra:
   - `npx @grok/agent-sdk login`, **oppure**
   - imposta `CURSOR_API_KEY` (o file/service account) nel secret store /
     `.env.local` / vault — **mai in chat**.
2. **GitHub locale** solo se non c’è `gh auth` né token (in hosting spesso
   basta `cursorAccount` al deploy).

Niente altro è obbligatorio per chiamare le cinque istanze.

## Tool

```bash
npx @grok/agent-sdk tool call auto_configure_review_connections --dir . --input '{"ensureTemplate":true}'
npx @grok/agent-sdk tool call get_reviewer_connections --dir . --input '{}'
```
