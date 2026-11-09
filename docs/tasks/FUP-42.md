# FUP-42 — Monte ore personale: classe mancante, uscite fisse, lettura registrata

- Priorità: P2
- Area: Presenze (TT-2)
- Livello: media
- Chi: —
- File: `apps/api/src/mandatory-hours`, `apps/api/src/statistics/statistics.service.ts`, `packages/db/src/schema/student-annual-minutes.ts`, `apps/api/src/school-settings/criteria.ts` (`PERSONAL_MINUTES`)
- Esempio: il gruppo `PERSONAL_MINUTES`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Un monte ore per uno studente senza classe nell'anno è rifiutato con un codice stabile. Una voce (all'inizio no) registra in `audit_log` la lettura dell'elenco con motivi e atto. Le uscite anticipate fisse di un orario ridotto diventano permessi permanenti collegati al monte ore, non assenze.

Aperto da TT-2 (8/11).
