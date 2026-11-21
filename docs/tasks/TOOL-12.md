# TOOL-12 — Un solo giro del cruscotto delle supplenze: l'API chiama `coverDay()`

- Priorità: P1 (un solo motore per il cruscotto del registro e lo strumento: decisione 2026-11-21)
- Area: Strumenti separati › Supplenze
- Modo: entrambi (il cruscotto del registro e lo strumento da solo con lo stesso motore)
- Livello: difficile
- Chi: —
- File: `packages/domain/src/cover-day.ts`, `CoverService.dashboardIn` in `apps/api/src/cover/cover.service.ts`
- Esempio: i pezzi già in comune (`teacherHourState`, `coTeacherCovers`, `hourPosition`, `rankCandidates`)
- Controllo: le suite e2e delle supplenze in `apps/api/src/cover/`, `packages/domain/src/cover-day.test.ts`
  (lo stesso caso di `cover.e2e.test.ts`), poi `pnpm check`

Resta da TOOL-2 (chiusa il 20/11/2026). Le regole sono nel dominio, ma l'ordine dei passi è scritto due volte:
in `dashboardIn` (con il database) e in `coverDay()` (su dati semplici, per lo strumento). Se uno dei due cambia,
lo strumento e il registro possono dare cruscotti diversi.

Fatto quando: `dashboardIn` legge i dati, costruisce un `CoverDayInput` e chiama `coverDay()`; il risultato delle
suite e2e non cambia. Niente migrazioni.
