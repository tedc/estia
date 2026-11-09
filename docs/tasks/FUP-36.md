# FUP-36 — Colloqui generali: annullare un pomeriggio e contare per famiglia

- Priorità: P2
- Area: Colloqui (MEE-2)
- Livello: media
- Chi: —
- File: `apps/api/src/meetings/meetings.service.ts`, `apps/api/src/meetings/meetings.controller.ts`, `packages/db/src/schema/meetings.ts`, `apps/web/src/app/(app)/segreteria/colloqui`, `apps/api/src/school-settings/criteria.ts` (`MEETINGS`)
- Esempio: `POST meeting-slots/:id/cancel`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: `POST meeting-days/:id/cancel` annulla in blocco un pomeriggio con motivo (colonne di annullamento su `meeting_days`, migrazione additiva) e avvisa le famiglie prenotate. Il limite di colloqui si può contare per figlio o per famiglia, a scelta della scuola (all'inizio per figlio); il tetto tecnico di 10 blocchi per docente diventa un parametro.

Aperto da MEE-2 (8/11).
