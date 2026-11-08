# Note per l'integrazione: CONF-8 (branch card/conf-8)

Quali registri delle delibere legge tutto il personale: scelta della scuola, non più
`PUBLIC_REGISTER` fisso in `apps/api/src/deliberations/deliberations.service.ts`.

## Migrazione (da generare con `pnpm --filter @registro/db db:generate`, poi rivedere)

Lo schema Drizzle è già cambiato (`packages/db/src/schema/schools.ts`, colonna
`publicRegisterBodyKinds`). L'SQL atteso, solo additivo, sul modello di 0092 e 0142:

```sql
ALTER TABLE "schools" ADD COLUMN "public_register_body_kinds" "body_kind"[] DEFAULT '{teachers_board,school_council,executive_board}' NOT NULL;--> statement-breakpoint
-- The presidenza chooses which registers of deliberations the whole staff reads (CONF-8).
GRANT UPDATE (public_register_body_kinds) ON schools TO registro_app;
```

- Nessuna tabella nuova: `schools` ha già la sua policy RLS e `SELECT` per `registro_app`
  (nessun `registro_enable_tenant_rls` da aggiungere).
- Il predefinito riproduce il comportamento di prima: le scuole esistenti non vedono differenze.
- La migrazione può stare in un unico file (non serve un secondo file per RLS/GRANT); se si
  preferisce il modello 0141/0142, il `GRANT` va nel file a mano subito dopo.

## Cosa è entrato

- Dominio: `DEFAULT_PUBLIC_REGISTER_KINDS` e `isPublicRegister(kind, publicKinds)` in
  `packages/domain/src/deliberations.ts`, con test.
- Contratti: `DeliberationSettingsSchema.publicRegisterFor` (facoltativo in scrittura: lasciato
  fuori, la scelta resta com'è, così i client di prima non si rompono; in lettura c'è sempre).
- API: gruppo `DELIBERATIONS` di `apps/api/src/school-settings/criteria.ts` legge e scrive la
  colonna; `publicRegisterKindsOf(tx)`; `requireRegisterAccess` la usa. Ogni modifica passa da
  `updateCriteria` e finisce in `audit_log` (`school.deliberation_settings`, con la scelta nei
  dettagli). E2e in `apps/api/src/deliberations/conf-8.e2e.test.ts` (predefinito, scelta della
  presidenza e suo effetto, audit, campo lasciato fuori, valore sconosciuto rifiutato).
- Web: blocco «Organi collegiali» in `/segreteria/parametri`
  (`apps/web/src/app/(app)/segreteria/parametri/deliberation-settings-block.tsx`), con i registri
  pubblici, gli organi «collegio perfetto» e la regola della parità (prima non c'era una schermata
  per `/school/deliberation-settings`). E2e Playwright in `apps/web/e2e/admin.e2e.ts`
  (test «calendario e parametri»).
- Documenti: `docs/api.md`, `docs/data-model.md`, scheda `docs/tasks/CONF-8.md` segnata fatta.

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Quali registri delle delibere legge tutto il personale lo sceglie la scuola (CONF-8)

Il registro delle delibere di collegio dei docenti, consiglio d'istituto e giunta esecutiva lo
leggeva tutto il personale per regola fissa nel codice; gli altri organi solo i componenti e la
segreteria. Di legge c'è solo la pubblicità all'albo degli atti del consiglio d'istituto
(D.Lgs. 297/1994, art. 43): il resto è una scelta della scuola. Ora è `schools.public_register_body_kinds`
nel gruppo `DELIBERATIONS` (`publicRegisterFor` di `/school/deliberation-settings`), con quei tre
organi come predefinito; la presidenza la cambia da «Parametri della scuola» e ogni modifica va in
`audit_log`. La segreteria (amministrazione) legge comunque tutti i registri. Il campo è facoltativo
in scrittura: un client che non lo conosce non cancella la scelta.
```

## Riga per `docs/devlog.md`

```md
- CONF-8: i registri delle delibere letti da tutto il personale sono una scelta della scuola (`schools.public_register_body_kinds`, `publicRegisterFor` di `/school/deliberation-settings`, `isPublicRegister` nel dominio); blocco «Organi collegiali» in `/segreteria/parametri`; migrazione da generare; e2e API e web da eseguire con il database.
```

## Aperto

- Generare e rivedere la migrazione, poi eseguire `apps/api/src/deliberations/conf-8.e2e.test.ts`,
  `apps/api/src/school-settings/criteria.e2e.test.ts` e l'e2e web di `admin.e2e.ts`.
- In `docs/gaps.md` segnare CONF-8 come chiusa.
- La scheda citava `requireBodyReader`: nel codice la funzione si chiama `requireRegisterAccess`.
