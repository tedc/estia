# TT-2 — Monte ore personalizzato per studente

- Priorità: P1
- Area: Colloqui e orario
- Livello: media
- Chi: —
- File: `apps/api/src/students/validity.ts`, `packages/domain/src/attendance.ts`
- Esempio: la specifica `apps/api/src/students/tt-2.e2e.test.ts` (test saltati, `// TASK TT-2`)
- Controllo: `pnpm --filter @registro/domain exec vitest run src/attendance.test.ts`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/students/tt-2.e2e.test.ts` e fallo passare: `POST /students/:id/annual-minutes` (amministrazione, con motivo e atto) dà allo studente il proprio monte ore, mai oltre quello della classe (`above_class_minutes` 400); il limite di assenze si calcola su di esso. Quali esoneri riducono il monte ore per legge è una voce «Da verificare»

Test di permesso negato che devono restare verdi: `apps/api/src/students/student-lessons.e2e.test.ts` (letture negate a chi non è della classe); il nuovo `POST /students/:id/annual-minutes` dà `role_required` al docente.
