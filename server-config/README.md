# ServerConfig

Agente Agent SDK che **configura, mette in funzione e mantiene** un server
Linux per **modelli AI locali** e **grafica**, con report semplici per utenti
non tecnici.

## Cosa fa

- Confronta **Hetzner Helsinki** vs **acquisto hardware** (con costi)
- Deploy da zero: OS Linux, GPU, stack LLM, grafica, Google Drive
- Manutenzione e consulenza continua
- Monitoraggio risorse con avvisi
- Backup locali + Drive
- Registro accessi/uso
- Sicurezza base e **tutela legale semplificata** (segnala quando serve un professionista)

## Quick start

```bash
cd server-config
npm install
npx @grok/agent-sdk login
npx @grok/agent-sdk dev
# playground: http://127.0.0.1:3000/playground
```

## Costi Hetzner HEL1 (IVA esclusa, listino ufficiale)

| Piano | Spec chiave | €/mese | Setup | Anno 1 |
| --- | --- | --- | --- | --- |
| **GEX45** | 64 GB RAM, 24 GB VRAM, 2×512 GB NVMe | 214 | 209 | ≈ 2.777 |
| **GEX63** | 128 GB RAM, 96 GB VRAM, 2×1.92 TB | 999 | 999 | ≈ 12.987 |

Stima acquisto hardware equivalente: circa **€3.500–5.500** (64 GB) o
**€5.000–8.000** (128 GB), più elettricità.

Dettaglio: `bot/sandbox/workspace/COSTI.md`.

## Checks

```bash
npx @grok/agent-sdk validate --dir .
npx tsc --noEmit -p .
npx @grok/agent-sdk tool call compare_deployment_options --dir . --input '{"preferRamGb":64}'
npx @grok/agent-sdk eval --dir . --list
```
