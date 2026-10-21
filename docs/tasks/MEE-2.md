# MEE-2 — Colloqui generali

- Priorità: P1
- Area: Colloqui e orario
- Livello: media
- Chi: —
- File: `apps/api/src/meetings/meetings.service.ts`
- Esempio: `apps/api/src/meetings/meetings.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/meetings`, poi `pnpm check`
- Fatto quando: un test e2e prova un pomeriggio di colloqui con tutti i docenti della classe e una
  prenotazione per docente per famiglia
