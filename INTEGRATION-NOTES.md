# Note di integrazione: PLAN-4 (ramo card/plan-4)

Alla famiglia arriva la notifica di una versione approvata da firmare (PEI, PDP, PFI). La scuola
sceglie per quali tipi di documento avvisare.

## Migrazione da generare

Lo schema Drizzle è già cambiato (`packages/db/src/schema/schools.ts` › `planSignNoticeKinds`;
l'enum `notification_kind` prende i valori da `NOTIFICATION_KINDS` del dominio, ora con
`plan_to_sign` in fondo). Generare con `pnpm --filter @registro/db db:generate` e controllare che
l'SQL sia questo (numeri dopo 0193, o i prossimi liberi):

`0194_plan_sign_notice.sql`

```sql
ALTER TYPE "public"."notification_kind" ADD VALUE 'plan_to_sign';--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "plan_sign_notice_kinds" "student_plan_kind"[] DEFAULT '{pei,pdp,pfi}' NOT NULL;
```

`0195_plan_sign_notice_grants.sql` (a mano, come 0142)

```sql
-- Grants for PLAN-4 (0194). No new table: schools already has its RLS, notification_outbox too.
-- The presidenza changes the column (PLAN_SIGN_NOTICE, the API checks it).
GRANT UPDATE (plan_sign_notice_kinds) ON schools TO registro_app;
```

Nessuna tabella nuova, quindi niente `registro_enable_tenant_rls`. `ALTER TYPE … ADD VALUE` non
si usa nella stessa transazione in cui è aggiunto: nessuna riga di questa migrazione lo usa.
Default `{pei,pdp,pfi}` = la specifica della scheda (si avvisa per ogni tipo).

Se nello stesso giro entra anche PLAN-6 (`plan_deadline`, sempre in fondo a
`NOTIFICATION_KINDS`): l'ordine nell'enum di Postgres segue l'ordine delle migrazioni, quello del
dominio e dei contratti va tenuto uguale (il test `apps/api/src/common/vocabulary.test.ts` confronta
dominio e contratti); i conteggi della matrice delle preferenze (`toHaveLength(24)` in
`packages/domain/src/notifications.test.ts` e
`apps/api/src/notifications/school-notification-defaults.e2e.test.ts`) salgono a 26.

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Avviso alla famiglia di un documento da firmare (PLAN-4)

Quando una versione di PEI, PDP o PFI è approvata, la notifica `plan_to_sign` (in fondo a
`NOTIFICATION_KINDS`) va a chi la firma: i tutori che possono agire sul registro (mai chi è escluso
da un provvedimento del tribunale; per lo studente maggiorenne come ha deciso la scuola e lo
studente stesso, FAM-1) e lo studente per il suo PFI, come in `POST student-plans/:id/sign`. Porta
solo l'id del documento e lo studente: mai il tipo né il contenuto, che rivelano la salute (dati
particolari, art. 9 GDPR); l'email e la schermata delle preferenze dicono solo «Un documento da
firmare». Il worker ricontrolla alla consegna che il tutore possa ancora agire, come per gli altri
tipi. Per quali tipi di documento avvisare è una scelta della scuola: molte firmano il PEI su carta
alla riunione del GLO e non vogliono che la famiglia lo cerchi nel registro. `kinds` in
`/school/plan-sign-notice-settings` (colonna `schools.plan_sign_notice_kinds`, tutti e tre
all'inizio), lo cambia la presidenza; un tipo tolto si firma lo stesso, senza avviso. Il modo
(subito, riepilogo, mai) segue le preferenze della persona e i predefiniti della scuola (CONF-3).
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — PLAN-4: notifica `plan_to_sign` all'approvazione di una versione, a chi firma (tutori che possono agire, lo studente per il suo PFI), solo l'id; la scuola sceglie per quali tipi avvisare (`/school/plan-sign-notice-settings`, blocco «Avviso dei documenti da firmare» in Parametri). Migrazioni 0194-0195 da generare; specifica `plan-4.e2e.test.ts` senza skip (2 test), dominio +3, db +1, e2e web +1.
```

## Altro

- `docs/gaps.md`: togliere PLAN-4 dall'indice (scheda chiusa in `docs/tasks/PLAN-4.md`).
- La specifica è stata aggiustata come in PERS-1: una notifica è una riga per canale (push ed
  email), quindi il test guarda solo le righe `push`; aggiunti il controllo che la notifica non
  porti il contenuto e il caso della scelta della scuola (un tipo tolto non avvisa; scrive solo la
  presidenza; un tipo ripetuto è un 400).
- Da far girare con il database di test: `apps/api/src/student-plans/*.e2e.test.ts` (in
  particolare `plan-4` e `plan-cycle` con `plan_signature_denied`),
  `apps/api/src/worker/deliver.e2e.test.ts` (tutore escluso: `skipped`),
  `apps/api/src/notifications/*.e2e.test.ts`, `packages/db/src/plan-cycle.test.ts`, e l'e2e web
  `parametri: la presidenza sceglie quali documenti da firmare si avvisano`.
- Da verificare: se la famiglia va avvisata a ogni fase (iniziale, verifica intermedia, verifica
  finale) o solo alla prima; oggi a ogni approvazione, perché ogni versione approvata si firma. Se
  serve, è un'altra opzione dello stesso gruppo (`stages`).
- Da verificare: se lo studente maggiorenne debba firmare (e quindi essere avvisato) anche il suo
  PEI o PDP; oggi firma solo il suo PFI, come in `sign()`: cambiarlo tocca la regola di firma, non
  questa scheda.
