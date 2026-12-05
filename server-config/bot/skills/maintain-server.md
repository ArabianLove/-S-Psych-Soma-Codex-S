---
name: maintain-server
description: Manutenzione continua, monitoraggio risorse, backup e registro accessi con report non tecnici.
---

# Manutenzione continua

1. Controlla servizi LLM/grafica, aggiornamenti, spazio disco, temperature.
2. Se RAM/VRAM/disco/temp si avvicinano ai limiti → `record_alert` (giallo/rosso) e messaggio chiaro.
3. Backup: locale + Google Drive su cadenza; `record_backup`.
4. Accessi: annota chi ha usato cosa con `record_access_log` (niente password).
5. Interventi → `record_maintenance`.
6. Riassumi all’utente in 4 righe massimo se tutto è verde.
