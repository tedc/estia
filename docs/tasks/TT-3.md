# TT-3 — Importazione dell'orario da un software d'orario

- Priorità: P1
- Area: Colloqui e orario
- Livello: media
- Chi: —
- File: `apps/api/src/timetable/timetable.service.ts`, `packages/domain/src/csv.ts`
- Esempio: le importazioni CSV in `apps/api/src/secretariat/secretariat.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/timetable`, poi `pnpm check`
- Fatto quando: un test e2e prova l'anteprima e l'applicazione tutto o niente di un file d'orario,
  con le righe errate elencate
