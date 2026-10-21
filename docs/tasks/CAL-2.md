# CAL-2 — Lezioni e assenze rifiutate nei giorni di chiusura

- Priorità: P1
- Area: Calendario e parametri della scuola
- Livello: media
- Chi: —
- File: `apps/api/src/register/register.service.ts`, `apps/api/src/presence/presence.service.ts`
- Esempio: `apps/api/src/calendar/school-calendar.ts` e l'assenza rifiutata durante un'uscita in
  `apps/api/src/trips/trip-days.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/register src/presence`, poi `pnpm check`
- Fatto quando: un test e2e prova che firmare una lezione o segnare un'assenza in un giorno di
  chiusura della classe dà un errore con codice stabile (nuovo in `apps/api/src/common/api-errors.ts`)
