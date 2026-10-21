# TT-3 — Importazione dell'orario da un software d'orario

- Priorità: P1
- Area: Colloqui e orario
- Livello: media
- Chi: —
- File: `apps/api/src/timetable/timetable.service.ts`, `packages/domain/src/csv.ts`
- Esempio: la specifica `apps/api/src/timetable/tt-3.e2e.test.ts` (test saltati, `// TASK TT-3`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/timetable`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/timetable/tt-3.e2e.test.ts` e fallo passare: le importazioni accettano `kind: 'timetable'` (`Classe;Giorno;Ora;Materia;Durata`, aggiunto in fondo a `IMPORT_KINDS`) con anteprima, righe errate elencate, applicazione tutto o niente sulle cattedre esistenti, nessun doppione

Test di permesso negato che devono restare verdi: `apps/api/src/secretariat/secretariat.e2e.test.ts` (`role_required`, `not_for_yourself`).
