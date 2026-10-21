# TRIP-1 — Accompagnatore in più per studenti con disabilità

- Priorità: P1
- Area: Famiglie, consensi e uscite
- Livello: media
- Chi: —
- File: `packages/domain/src/trips.ts`, `apps/api/src/trips/trips.service.ts`
- Esempio: la specifica `apps/api/src/trips/trip-1.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/trips`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/trips/trip-1.e2e.test.ts` (commento `// TASK TRIP-1`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Test di permesso negato che devono restare verdi: tutti quelli di `apps/api/src/trips/trips.e2e.test.ts` (`not_your_class`, `role_required`, `not_your_trip`, `student_not_in_trip_classes`) e `apps/api/src/student-plans/special-data.e2e.test.ts` (`special_data_denied`, SEC-1).
Regola di legge incerta: il numero di accompagnatori in più per studente (C.M. 291/1992) diventa un parametro della scuola, con una voce «Da verificare» in `docs/decisions.md`.
