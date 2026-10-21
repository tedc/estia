# TRIP-3 — Uscita di una parte della classe e accompagnatori assenti

- Priorità: P1
- Area: Uscite
- Livello: difficile
- Chi: —
- File: `apps/api/src/trips/trip-days.ts` (`tripHoursOfClasses`), `apps/api/src/today/today.service.ts`,
  `apps/api/src/cover/cover.service.ts`
- Esempio: `tripHoursOfStudents` in `apps/api/src/trips/trip-days.ts` (solo chi ha l'autorizzazione)
- Controllo: `pnpm --filter @registro/api exec vitest run src/trips src/today src/cover`, poi `pnpm check`
- Fatto quando: due test e2e in `apps/api/src/trips/trips.e2e.test.ts`: (1) con una parte della
  classe a scuola, il cruscotto del docente che non accompagna chiede ancora la firma dell'ora;
  (2) l'accompagnatore risulta assente nelle sue altre classi in quelle ore e compare tra le ore
  scoperte di `GET /cover`, non tra i docenti liberi

Oggi `tripHoursOfClasses` toglie dal cruscotto tutte le ore della classe anche se parte solo uno
studente; e gli accompagnatori non sono trattati come assenti. **Da decidere con l'umano**: da quale
quota di partecipanti la classe si considera fuori (tutti? la maggioranza?). Una regola incerta
diventa un parametro della scuola, con una voce «Da verificare» in `docs/decisions.md`.

Test di permesso negato che devono restare verdi: tutti quelli di `apps/api/src/trips/trips.e2e.test.ts`
(`not_your_class`, `role_required`, `not_your_trip`, `student_not_in_trip_classes`).
