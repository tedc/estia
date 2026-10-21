# NOT-1 — Worker delle notifiche: lettura della coda

- Priorità: P2
- Area: 
- Livello: difficile
- Chi: —
- File: una nuova app worker in `apps/`, `.dependency-cruiser.cjs`, `docs/architecture.md`
- Esempio: `apps/api/src/common/notify.ts` (scrive la coda), `packages/db/src/schema/notifications.ts`
- Controllo: i test della nuova app, `pnpm layers`, poi `pnpm check`
- Fatto quando: un test prova che il worker prende le righe `pending` di `notification_outbox`
  dentro `withTenant()`, le segna `sent`, e due worker non prendono la stessa riga
