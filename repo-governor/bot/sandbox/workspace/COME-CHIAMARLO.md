# Come parlare con repo-governor

1. **Playground** — da `repo-governor/` lancia `npx @grok/agent-sdk dev`,
   poi apri http://127.0.0.1:3000/playground e scrivi come in una chat.
2. **Terminale** — `npx @grok/agent-sdk run --dir . --message "…"`.
3. **Deploy Cursor** — apri il link playground del deployment.
4. **GitHub** — commenta `@repo-governor` su una PR o issue (repo in watch).

Esempi: «Elenca i miei repo», «Cos’è Git rispetto a GitHub?»,
«Come sta Copy-and-the-code?», «PR pronta, massimo 2: Grok e Codex»,
«Nessuna revisione AI su questa», «Usa anche Rabbit Code e Codacy».

**Revisioni:** se non dici nulla → default **3** (Grok, Claude Opus, Codex).
Puoi scendere a **0** o salire a **5**; Rabbit/Codacy solo se li nomini.

**Scritture su GitHub:** propone → tu Approvi nel playground → esegue.
