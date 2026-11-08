# TT-2 — Monte ore personalizzato per studente

- Priorità: P1
- Area: Colloqui e orario
- Livello: difficile
- Chi: —
- Fatto il 8/11: tabella `student_annual_minutes` (monte ore dell'anno con motivo e atto, si annulla), `POST/GET students/:id/annual-minutes`, limite delle assenze sul monte ore personale; motivi ammessi e atto obbligatorio sono scelte della scuola (`GET`/`POST school/personal-minutes-settings`, «Parametri della scuola»); scheda della segreteria. Migrazione da generare (INTEGRATION-NOTES.md)
- File: `apps/api/src/students/validity.ts`, `packages/domain/src/attendance.ts`
- Esempio: la specifica `apps/api/src/students/tt-2.e2e.test.ts` (test saltati, `// TASK TT-2`)
- Controllo: `pnpm --filter @registro/domain exec vitest run src/attendance.test.ts`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/students/tt-2.e2e.test.ts` e fallo passare: `POST /students/:id/annual-minutes` (amministrazione, con motivo e atto) dà allo studente il proprio monte ore, mai oltre quello della classe (`above_class_minutes` 400); il limite di assenze si calcola su di esso. Quali esoneri riducono il monte ore per legge è una voce «Da verificare»

Test di permesso negato che devono restare verdi: `apps/api/src/students/student-lessons.e2e.test.ts` (letture negate a chi non è della classe); il nuovo `POST /students/:id/annual-minutes` dà `role_required` al docente.

**Serve una migrazione (2026-10-21).** Un orario ridotto per studente non ha dove stare: serve una tabella (per esempio `student_reduced_hours` con ore settimanali, date e motivo) o colonne sull'iscrizione. Gli esoneri che ci sono (`exemptions`: pratica di educazione fisica) non tolgono ore dal monte ore: lo studente è presente. Per questo il livello è salito a `difficile`.
