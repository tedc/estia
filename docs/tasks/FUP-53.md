# FUP-53 — Codici di attivazione dei libri: conservazione e cancellazione

- Priorità: P2
- Area: Libri (TXT-2)
- Livello: media
- Chi: —
- File: `apps/api/src/textbooks/textbooks.service.ts`, `apps/api/src/school-settings/criteria.ts` (`TEXTBOOK_LIST`), `apps/api/src/worker`
- Esempio: la cancellazione dei dati scaduti di PERS-10 in `apps/api/src/worker`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Una voce di `TEXTBOOK_LIST` dice dopo quanti mesi i codici di attivazione salvati si cancellano (all'inizio: mai, come oggi). Quando la scuola spegne i codici, una scelta dice se quelli già salvati si cancellano subito.

Aperto da TXT-2 (8/11).
