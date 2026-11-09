# FUP-21 — Ore eccedenti nella pagina del docente e supplenze parziali

- Priorità: P2
- Area: Personale (PERS-14)
- Livello: media
- Chi: —
- File: `apps/web/src/app/(app)/personale/page.tsx`, `apps/api/src/staff-records/extra-hours.service.ts`, `packages/domain/src/extra-hours.ts`, `apps/api/src/school-settings/criteria.ts` (`EXTRA_HOURS`)
- Esempio: `apps/web/src/app/(app)/personale/attendance-block.tsx`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Il docente vede in `/personale` le sue ore eccedenti per mese, dall'API che esiste già. La scuola sceglie, in `EXTRA_HOURS`, come conta una supplenza che recupera solo parte dei minuti dovuti (all'inizio: non conta) e se contano i corsi di potenziamento (all'inizio: no).

Aperto da PERS-14 (8/11).
