# FUP-17 — Ricorso disciplinare dalla webapp della famiglia e schermata per deciderli

- Priorità: P1
- Area: Disciplina (HYB-8)
- Livello: media
- Chi: —
- File: `apps/web/src/app/(app)/famiglia/[sid]/discipline-notices.tsx`, `apps/web/src/app/(app)/studenti/[id]/discipline-paper.tsx`, `apps/api/src/discipline/discipline.controller.ts` (`disciplinary-measures/:id/appeals`, `disciplinary-appeals/:id/decision`)
- Esempio: `Ricorso su carta o PEC` in `apps/web/src/app/(app)/studenti/[id]/discipline-paper.tsx`
- Controllo: un e2e Playwright in `apps/web/e2e/` con `expectAccessible`, poi `pnpm check`
- Fatto quando: La famiglia, o lo studente maggiorenne, presenta il ricorso dalla sua pagina entro i giorni previsti, quando la scuola lo prevede (`DISCIPLINE_PAPER`), con il pulsante e il termine calcolato dall'API. L'organo di garanzia ha una schermata con l'elenco dei ricorsi aperti e la decisione una sola volta (`POST disciplinary-appeals/:id/decision`). Un ricorso accolto annulla il provvedimento con motivo, come fa già l'API.

Aperto da HYB-8 (9/11): l'API esiste, la webapp no.
