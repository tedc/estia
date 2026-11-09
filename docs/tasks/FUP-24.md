# FUP-24 — Scegliere l'aula nella schermata e nell'import dell'orario

- Priorità: P2
- Area: Risorse e orario (RES-1)
- Livello: media
- Chi: —
- File: `apps/web/src/app/(app)/segreteria/orario/page.tsx`, `apps/api/src/timetable/timetable.service.ts` (`checkResourceHour`), `apps/api/src/resources/resources.service.ts`, `packages/contracts/src/timetable.ts`
- Esempio: `resourceId` già accettato dall'API dell'orario
- Controllo: un e2e dell'API con una prenotazione già fatta e un e2e web, poi `pnpm check`
- Fatto quando: La schermata dell'orario e l'import CSV scelgono l'aula di un'ora (l'API accetta già `resourceId`). Mettere in orario un'aula controlla le prenotazioni già fatte in quell'ora e le segnala senza cancellarle: cosa farne lo decide chi prepara l'orario, con la scelta della scuola in `BOOKINGS`.

Aperto da RES-1 (8/11).
