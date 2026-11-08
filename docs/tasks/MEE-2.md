# MEE-2 — Colloqui generali

- Priorità: P1
- Area: Colloqui e orario
- Livello: difficile
- Chi: —
- File: `apps/api/src/meetings/meetings.service.ts`
- Esempio: la specifica `apps/api/src/meetings/mee-2.e2e.test.ts` (test saltati, `// TASK MEE-2`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/meetings`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/meetings/mee-2.e2e.test.ts` e fallo passare: `POST /meeting-days` (presidenza) pubblica i blocchi di tutti i docenti delle classi indicate; una famiglia prenota al più un blocco per docente e per figlio quel pomeriggio (`one_per_teacher` 422)

Test di permesso negato che devono restare verdi: `apps/api/src/meetings/meetings.e2e.test.ts` (`role_required`, `not_your_teacher`).

**Fatto in parte, il resto vuole una migrazione (2026-10-21).** C'è `POST /meeting-days` (presidenza e segreteria: un pomeriggio di blocchi uguali per tutti i docenti delle classi scelte) con il test in `apps/api/src/meetings/meeting-day.e2e.test.ts`, e la regola nel dominio (`teacherBookedThatDay` → `teacher_already_booked` in `packages/domain/src/meetings.ts`). Manca applicarla in `book()` solo ai blocchi del pomeriggio generale: per riconoscerli serve una colonna (`meeting_slots.meeting_day_id`) o una tabella `meeting_days`, cioè una migrazione. Applicarla a tutti i ricevimenti romperebbe il caso «due blocchi di fila con lo stesso docente» di `meetings.e2e.test.ts`. Test da far passare: il `it.skip` con `// TASK MEE-2` in `meeting-day.e2e.test.ts`.

**Fatto il 8/11:** tabella `meeting_days` e `meeting_slots.meeting_day_id`; in `book()` la regola vale solo per i blocchi del pomeriggio (`one_per_teacher`, 422), al più `blocks_per_teacher` per figlio e docente, scelto dalla scuola (`GET`/`POST /school/meeting-settings`, 1 all'inizio) e fissato alla pubblicazione; `GET /meeting-days` e la schermata `/segreteria/colloqui`. Migrazione da generare (vedi le note di integrazione del commit).
