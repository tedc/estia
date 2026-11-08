# DEL-2 — Presenze per punto all'ordine del giorno

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: —
- File: `apps/api/src/deliberations/deliberations.service.ts`, `apps/api/src/bodies/bodies.service.ts`
- Esempio: la specifica `apps/api/src/deliberations/del-2.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/deliberations`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/deliberations/del-2.e2e.test.ts` (commento `// TASK DEL-2`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Test di permesso negato che devono restare verdi: `apps/api/src/deliberations/deliberations.e2e.test.ts` (`body_role_required`, `not_a_member`), `apps/api/src/bodies/bodies.e2e.test.ts`.

**Serve una migrazione (2026-10-21).** Le presenze per punto all'ordine del giorno (chi esce prima di un punto) vogliono una tabella nuova, o una colonna su `agenda_items` con i presenti al voto. Per questo il livello è salito a `difficile`.

Fatto il 8/11: `presentAtItem`/`presentCountAtItem`/`attendanceMovementProblem` nel dominio, colonne `left_before_agenda_item_id` e `arrived_at_agenda_item_id` su `meeting_attendance`, `POST body-meetings/:id/attendance` le accetta, la delibera conta i presenti al suo punto, `presentCount` per punto in `GET body-meetings/:id`, la bozza del verbale scrive chi esce ed entra; colonne «Entra al punto» ed «Esce prima del punto» nella seduta. Migrazione da generare (INTEGRATION-NOTES.md).
