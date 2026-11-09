# FUP-16 — Schermata per i componenti di un organo collegiale

- Priorità: P1
- Area: Organi (PLAN-5)
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)/organi/page.tsx`, `apps/api/src/bodies/bodies.controller.ts` (`bodies/:id/members`, `body-members/:id/cancel`), `apps/web/e2e/admin.e2e.ts`
- Esempio: `apps/web/src/app/(app)/segreteria/gruppi/page.tsx` (membri di un gruppo)
- Controllo: un e2e Playwright in `apps/web/e2e/` con `expectAccessible`, poi `pnpm check`
- Fatto quando: Da `/organi` chi lo può fare in API vede l'elenco dei componenti di un organo, ne aggiunge uno (docente, genitore, studente, ATA, specialista esterno come lo specialista ASL del GLO, con `qualification`) e lo toglie con motivo, come l'API chiede. Oggi si può fare solo dall'API. Niente regole nuove nella pagina.

Aperto da PLAN-5 (9/11).
