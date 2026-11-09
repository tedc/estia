# FUP-71 — Segnali di rischio: letture registrate e avviso

- Priorità: P2
- Area: Statistiche (STAT-1)
- Livello: media
- Chi: —
- File: `apps/api/src/statistics/statistics.service.ts`, `apps/api/src/school-settings/criteria.ts` (`RISK`), `apps/web/src/app/(app)/statistiche/page.tsx`
- Esempio: la lettura delle note sanitarie registrata in `audit_log`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Una voce di `RISK` sceglie se ogni lettura dei segnali di rischio va in `audit_log` (all'inizio no). Se la scuola lo sceglie, studenti e famiglie ricevono un avviso, il cui testo è un parametro della scuola.

Aperto da STAT-1 (8/11).
