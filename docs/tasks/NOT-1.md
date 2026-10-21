# NOT-1 — Worker delle notifiche: lettura della coda

- Priorità: P2
- Area: Notifiche
- Livello: difficile
- Chi: —
- File: una nuova app worker in `apps/`, `.dependency-cruiser.cjs`, `docs/architecture.md`
- Esempio: `apps/api/src/common/notify.ts` (scrive la coda), `packages/db/src/schema/notifications.ts`
- Controllo: i test della nuova app, `pnpm layers`, poi `pnpm check`
- Fatto quando: un test prova che il worker prende le righe `pending` di `notification_outbox`
  dentro `withTenant()`, le segna `sent`, e due worker non prendono la stessa riga

Dalla revisione del 21/10: prima di consegnare, il worker ricontrolla che il destinatario possa
ancora ricevere la notifica (un tutore escluso dal giudice dopo l'evento, `guardianMayAct` in
`apps/api/src/common/guardians.ts`) e scarta le righe che non può più ricevere. Un test lo prova.
`GET /me/notifications` oggi mostra anche le righe in coda prima dell'esclusione (contengono solo
id, nessun dato personale).
