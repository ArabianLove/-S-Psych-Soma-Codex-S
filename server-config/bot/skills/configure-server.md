---
name: configure-server
description: Deploy da zero di un server Linux per LLM locali e grafica (Hetzner HEL1 o hardware), con Drive e report semplici.
---

# Configurare il server

Usa questa skill per installazione e messa in funzione.

## Passi

1. Chiama `compare_deployment_options` (64 o 128 GB) e spiega i costi in italiano.
2. Chiedi conferma esplicita prima di noleggio/acquisto a pagamento.
3. OS: Ubuntu LTS; aggiornamenti; utente non-root; SSH chiave.
4. Driver Nvidia + CUDA/stack grafico; verifica VRAM ≥ 20 GB.
5. Stack LLM locale (es. Ollama o equivalente) come servizio che riparte da solo.
6. Tool grafici necessari all’uso dell’utente (senza aprire porte inutili).
7. Google Drive: collega via MCP account Cursor; cartella archivio dedicata.
8. Applica `security-baseline` e `legal-checklist`.
9. Attiva monitoraggio e piano backup.
10. Aggiorna `record_status` a ogni fase; chiudi con `record_outcome`.

## Report

Sempre: cosa fatto, stato, cosa serve dall’utente, prossimi passi.
