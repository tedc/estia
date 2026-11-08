# Note di integrazione: PERS-1 (ramo card/pers-1)

Notifiche dello sportello del personale: a chi decide alla presentazione, al richiedente alla
decisione. La scuola sceglie se avvisare anche il dirigente delle domande delegate al vicario.

## Migrazione da generare

Lo schema Drizzle è già cambiato (`packages/db/src/schema/schools.ts` ›
`staffPrincipalToldOfDelegated`; l'enum `notification_kind` prende i valori da
`NOTIFICATION_KINDS` del dominio). Generare con `pnpm --filter @registro/db db:generate` e
controllare che l'SQL sia questo (numeri dopo 0166, o i prossimi liberi):

`0167_staff_request_notifications.sql`

```sql
ALTER TYPE "public"."notification_kind" ADD VALUE 'staff_request';--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_principal_told_of_delegated" boolean DEFAULT false NOT NULL;
```

`0168_staff_request_notifications_grants.sql` (a mano, come 0144)

```sql
-- Grants for PERS-1 (0167). No new table: schools already has its RLS, notification_outbox too.
-- Only the principal changes the column (STAFF_DECIDERS.writers, the API checks it).
GRANT UPDATE (staff_principal_told_of_delegated) ON schools TO registro_app;
```

Nessuna tabella nuova, quindi niente `registro_enable_tenant_rls`. `ALTER TYPE … ADD VALUE` non
si usa nella stessa transazione in cui è aggiunto: nessuna riga di questa migrazione lo usa.
Default `false` = il comportamento più stretto (solo il vicario, che decide).

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Sportello del personale: chi riceve le notifiche (PERS-1)

Alla presentazione di una domanda (anche malattia e sciopero, che non si approvano ma servono per
le supplenze) la notifica `staff_request` va a chi la può decidere, secondo il `decider_role`
fissato sulla domanda: il DSGA, il dirigente, o il vicario per le domande delegate. Alla decisione
va al richiedente. La notifica porta solo l'id della domanda: mai il tipo (può rivelare salute o
sciopero) né l'esito, che restano dietro l'accesso; l'email dice solo «Una domanda allo sportello
del personale». Chi riceve una domanda delegata è una scelta della scuola: il dirigente può sempre
deciderla, ma molte scuole delegano proprio per non farlo avvisare; `principalToldOfDelegated` in
`/school/staff-decider-settings` (colonna `schools.staff_principal_told_of_delegated`, `false`
all'inizio), lo cambia solo il dirigente come il resto della delega. Il modo (subito, riepilogo,
mai) segue le preferenze della persona e i predefiniti della scuola (CONF-3), come ogni tipo.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — PERS-1: notifica `staff_request` a chi decide (presentazione) e al richiedente (decisione), solo l'id; la scuola sceglie se avvisare anche il dirigente delle domande delegate (`principalToldOfDelegated`, casella in Parametri). Migrazioni 0167-0168 da generare; specifica `pers-1.e2e.test.ts` senza skip (3 test), test del dominio +2.
```

## Altro

- `docs/gaps.md`: togliere PERS-1 dall'indice (scheda chiusa in `docs/tasks/PERS-1.md`).
- La specifica è stata aggiustata: una notifica è una riga per canale (push ed email), quindi il
  test guarda solo le righe `push`; aggiunto il caso della delega al vicario e della scelta della
  scuola. `conf-1.e2e.test.ts` ora si aspetta anche `principalToldOfDelegated: false` nei
  predefiniti; `school-notification-defaults.e2e.test.ts` e il test del dominio contano 22
  combinazioni (11 tipi × 2 canali) invece di 20.
- Da far girare con il database di test: `apps/api/src/staff-requests/*.e2e.test.ts`,
  `apps/api/src/notifications/*.e2e.test.ts`, `packages/db/src/staff-requests.test.ts`, e
  l'e2e web `parametri: il dirigente sceglie chi decide ferie e permessi del personale`.
- Da verificare: se le scuole vogliono anche avvisare il DSGA delle domande dei docenti decise
  (per il conteggio delle assenze) o il richiedente al ritiro: oggi no, si aggiunge come opzione
  dello stesso gruppo se serve.
