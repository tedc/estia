# ORA-4 — Generatore dell'orario: ritocchi a mano e ore bloccate

- Priorità: P1
- Area: Orario › Generatore (`docs/plans/2026-11-04-generatore-orario.md`)
- Livello: difficile
- Chi: —
- File: `apps/web/src/app/(app)/segreteria/orario/generatore/page.tsx` (`DraftView`), `apps/api/src/timetable-planning/drafts.service.ts`, il motore `packages/domain/src/timetable-solver.ts`
- Esempio: la pubblicazione (`publish` in `drafts.service.ts`) e il resoconto in italiano di `packages/domain/src/timetable-drafts.ts`
- Controllo: test del dominio e del modulo, e2e `admin.e2e.ts` con `expectAccessible`, poi `pnpm check`
- Fatto quando: nella bozza aperta si **sposta un'ora** (scambio fra due ore della stessa classe) e
  l'API la rifiuta se rompe una regola rigida, spiegandola come il resoconto; si **bloccano** alcune
  ore e «Rigenera» crea una bozza nuova che le tiene ferme (il motore accetta collocazioni fisse);
  una bozza rimasta «in corso» oltre qualche minuto (worker fermato) torna in coda da sola

Già fatto il 7/11: la schermata con settimana, ore delle cattedre, ore assenti e desiderata dei
docenti, bozze con i costi, vista per classe, docente e aula, pubblicazione da una data. Le aule
non passano all'orario in vigore: `timetable_entries` non ha la colonna (vedi `docs/decisions.md`,
7/11).

Fatto il 8/11: «Sposta» e «Scambia» due ore della stessa classe (rifiutato con le regole rigide come nel resoconto), ore bloccate e «Rigenera» che le tiene ferme (`fixed` del motore), bozza «in corso» da oltre 10 minuti di nuovo in coda. Integrata l'8/11 con le migrazioni 0167-0168 e l'e2e web in `admin.e2e.ts` (scambio e blocco, con `expectAccessible`; la bozza si genera con `pnpm --filter @registro/api drafts:once <scuola>`). Aperto: dopo uno scambio le aule di tutta la bozza si riabbinano, un'ora non toccata può cambiare aula fra quelle ammesse.
