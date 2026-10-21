# MEE-2 — Colloqui generali

- Priorità: P1
- Area: Colloqui e orario
- Livello: media
- Chi: —
- File: `apps/api/src/meetings/meetings.service.ts`
- Esempio: la specifica `apps/api/src/meetings/mee-2.e2e.test.ts` (test saltati, `// TASK MEE-2`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/meetings`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/meetings/mee-2.e2e.test.ts` e fallo passare: `POST /meeting-days` (presidenza) pubblica i blocchi di tutti i docenti delle classi indicate; una famiglia prenota al più un blocco per docente e per figlio quel pomeriggio (`one_per_teacher` 422)

Test di permesso negato che devono restare verdi: `apps/api/src/meetings/meetings.e2e.test.ts` (`role_required`, `not_your_teacher`).
