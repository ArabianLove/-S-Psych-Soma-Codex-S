# Come parlare con repo-governor

1. **Playground** — da `repo-governor/` lancia `npx @grok/agent-sdk dev`,
   poi apri http://127.0.0.1:3000/playground e scrivi come in una chat.
2. **Terminale** — `npx @grok/agent-sdk run --dir . --message "…"`.
3. **Deploy Cursor** — apri il link playground del deployment.
4. **GitHub** — commenta `@repo-governor` su una PR o issue (repo in watch).

Esempi di frasi: «Elenca i miei repo», «Cos’è Git rispetto a GitHub?»,
«Come sta Copy-and-the-code?», «Fa’ un riepilogo di tutto l’account».

**Scritture su GitHub:** l’agente propone → tu Approvi nel playground
(o via API approvals) → solo allora esegue. Senza Approve non cambia niente.
