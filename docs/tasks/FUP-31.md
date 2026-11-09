# FUP-31 — Tabellone dell'anno prima dopo il passaggio di classe

- Priorità: P2
- Area: Scrutini (SCR-3)
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)/famiglia/[sid]/pagelle/page.tsx`, `apps/api/src/scrutiny/outcomes.controller.ts` (`classes/:id/published-outcomes`)
- Esempio: `lastClassOf` in `apps/api/src/subject-absences/subject-absences.ts`
- Controllo: un e2e Playwright in `apps/web/e2e/` con `expectAccessible`, poi `pnpm check`
- Fatto quando: Dalla pagina delle pagelle la famiglia apre il tabellone dell'anno precedente anche dopo il passaggio di classe, entro i giorni scelti dalla scuola in `TABELLONE`.

Aperto da SCR-3 (8/11).
