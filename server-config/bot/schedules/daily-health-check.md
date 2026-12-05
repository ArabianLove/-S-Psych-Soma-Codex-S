---
cron: "0 8 * * *"
---

Esegui il controllo salute giornaliero del server (manutenzione continua).

1. Usa la skill `maintain-server`.
2. Controlla (o chiedi lo stato se non hai accesso diretto) RAM, VRAM, disco, temperatura, servizi LLM/grafica.
3. Registra eventuali avvisi con `record_alert`.
4. Registra un riassunto manutenzione con `record_maintenance`.
5. Se serve un backup scaduto, segnalalo e usa `record_backup` con status scheduled/failed.
6. Rispondi in italiano semplice: semaforo + 3–5 righe.
