# MEE-3 — Colloqui online e promemoria

- Priorità: P1
- Area: Colloqui e orario
- Livello: media
- Chi: —
- File: `apps/api/src/meetings/meetings.service.ts`, `apps/api/src/common/notify.ts`
- Esempio: le notifiche dei colloqui in `apps/api/src/meetings/meetings.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/meetings`, poi `pnpm check`
- Fatto quando: un test e2e prova che un orario online ha il collegamento visibile solo a chi ha
  prenotato e che la prenotazione mette in coda un promemoria
