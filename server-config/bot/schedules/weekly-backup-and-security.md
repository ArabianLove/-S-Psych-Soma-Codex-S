---
cron: "0 9 * * 1"
---

Controllo settimanale backup, sicurezza e note legali di base.

1. Verifica ultimo backup locale e Google Drive; registra con `record_backup`.
2. Rivedi baseline sicurezza (`security-baseline`) e `record_security_check` overall.
3. Se ci sono nuovi modelli/software installati, aggiorna `legal-checklist`.
4. Riassumi all’utente: cosa è a posto, cosa serve da loro, se serve un professionista.
