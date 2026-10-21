# CAL-2 — Lezioni e assenze rifiutate nei giorni di chiusura

- Priorità: P1
- Area: Calendario e parametri della scuola
- Livello: facile
- Chi: —
- File: `apps/api/src/register/register.service.ts`, `apps/api/src/presence/presence.service.ts`
- Esempio: la specifica `apps/api/src/calendar/cal-2.e2e.test.ts` (test saltati, `// TASK CAL-2`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/register src/presence`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/calendar/cal-2.e2e.test.ts` e fallo passare: codice nuovo `no_lessons_that_day` (422) per lezioni e assenze nei giorni senza lezione della classe (chiusure della scuola, del plesso, della classe; festività), con la regola già in `classDayStatus` (`apps/api/src/calendar/school-calendar.ts`)

Test di permesso negato che devono restare verdi: `apps/api/src/register/register.e2e.test.ts` (`not_your_class`) e `apps/api/src/calendar/calendar.e2e.test.ts` (`role_required`).
