# Integration notes: PAG-6 (rimborso di un avviso pagato)

Branch card/pag-6. No database was touched and no file was created in `packages/db/drizzle/`:
the integrator generates the migration from the Drizzle schema
(`packages/db/src/schema/payments.ts`, `packages/db/src/schema/schools.ts`), checks it against the
SQL below, and writes the RLS/grants migration by hand. Then runs the DB tests
(`packages/db/src/payments.test.ts`) and the API e2e (`apps/api/src/payments/`), all written and
skipped here for lack of a database.

## Migration 1 (generated, e.g. `0194_payment_refunds.sql`)

No new table: six nullable columns on `payment_notices` (the refund is an act on the notice,
once), two columns with defaults on `schools` (the school's choice). Additive only.

```sql
ALTER TABLE "payment_notices" ADD COLUMN "refunded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payment_notices" ADD COLUMN "refunded_on" date;--> statement-breakpoint
ALTER TABLE "payment_notices" ADD COLUMN "refunded_by" text;--> statement-breakpoint
ALTER TABLE "payment_notices" ADD COLUMN "refund_reason" text;--> statement-breakpoint
ALTER TABLE "payment_notices" ADD COLUMN "refund_amount_cents" integer;--> statement-breakpoint
ALTER TABLE "payment_notices" ADD COLUMN "refund_reference" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "refund_partial_allowed" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "refund_reference_required" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "payment_notices" ADD CONSTRAINT "payment_notices_refunded_by_users_id_fk" FOREIGN KEY ("refunded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_notices" ADD CONSTRAINT "payment_notices_refund_check" CHECK (("payment_notices"."refunded_at" is null and "payment_notices"."refunded_on" is null and "payment_notices"."refunded_by" is null and "payment_notices"."refund_reason" is null and "payment_notices"."refund_amount_cents" is null and "payment_notices"."refund_reference" is null) or ("payment_notices"."refunded_at" is not null and "payment_notices"."refunded_on" is not null and "payment_notices"."refunded_by" is not null and "payment_notices"."refund_reason" is not null and btrim("payment_notices"."refund_reason") <> '' and char_length("payment_notices"."refund_reason") <= 500 and "payment_notices"."refund_amount_cents" between 1 and "payment_notices"."amount_cents" and "payment_notices"."paid_at" is not null and "payment_notices"."cancelled_at" is null and "payment_notices"."refunded_on" >= ("payment_notices"."paid_at" at time zone 'Europe/Rome')::date and ("payment_notices"."refund_reference" is null or (btrim("payment_notices"."refund_reference") <> '' and char_length("payment_notices"."refund_reference") <= 80))));
```

Check that drizzle-kit wrote the check exactly as above (the schema is the source).

## Migration 2 (by hand, e.g. `0195_payment_refunds_rls.sql`)

`payment_notices` already has RLS (`0085_payments_rls.sql`, `registro_enable_tenant_rls`) and
`GRANT SELECT, INSERT`; nothing to enable. Only column grants, and the guard trigger function must
be replaced: today `registro_guard_payment_notice()` refuses **every** update of a paid notice,
so the refund would be refused by the database.

```sql
-- The refund of a paid notice (PAG-6): an act on the notice, once, with reason, author and day;
-- the payment stays as the partner reported it (check payment_notices_refund_check).
GRANT UPDATE (refunded_at, refunded_on, refunded_by, refund_reason, refund_amount_cents,
  refund_reference) ON payment_notices TO registro_app;--> statement-breakpoint
-- Paid once; a paid notice changes only to record its refund, once, and nothing else with it; a
-- refunded or cancelled notice does not change.
CREATE OR REPLACE FUNCTION registro_guard_payment_notice() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.refunded_at IS NOT NULL THEN
    RAISE EXCEPTION 'payment notice already refunded' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'payment notice cancelled' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.paid_at IS NOT NULL AND (
    NEW.refunded_at IS NULL
    OR (NEW.paid_at, NEW.payment_reference, NEW.payment_recorded_at,
        NEW.cancelled_at, NEW.cancelled_by, NEW.cancellation_reason)
       IS DISTINCT FROM
       (OLD.paid_at, OLD.payment_reference, OLD.payment_recorded_at,
        OLD.cancelled_at, OLD.cancelled_by, OLD.cancellation_reason)
  ) THEN
    RAISE EXCEPTION 'payment notice already paid' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
-- The school's choices on refunds: changed by the presidenza (POST /school/refund-settings),
-- every change in audit_log.
GRANT UPDATE (refund_partial_allowed, refund_reference_required) ON schools TO registro_app;
```

The trigger `guard_payment_notice` (BEFORE UPDATE, from 0085) stays and now calls the new body.
Expected messages are asserted in `packages/db/src/payments.test.ts` («is refunded once…»): the
existing «is paid once, never changed…» test must stay green with the new function.

## `docs/decisions.md` entry (2026-11-08)

```markdown
### 2026-11-08 — Rimborso di un avviso pagato: un atto sull'avviso, fuori da pagoPA (PAG-6)

Un avviso pagato si rimborsa con `POST payment-notices/:id/refund` (chi ha `payments.manage`):
motivo, giorno del bonifico, importo (vuoto = tutto) e riferimento del bonifico (CRO/TRN)
facoltativo. Il rimborso è un atto da conservare: si registra una volta, sulle colonne
`refund_*` di `payment_notices`, e l'avviso resta pagato (`paid_at` e ricevuta non cambiano), con
lo stato nuovo `refunded` (valore aggiunto a `PAYMENT_STATUSES`; i client tollerano gli stati che
non conoscono). Il denaro torna al pagatore con un bonifico della scuola, fuori da pagoPA: al
partner di pagamento non si chiede niente e la posizione resta pagata presso di lui (con il
driver finto in sviluppo e nei test). Nel riepilogo `paidCents` resta l'incassato (rimborsati
compresi) e `refundedCents` dice quanto è tornato indietro. La famiglia riceve la notifica
`payment`. Scelte della scuola (regolamento dei contributi del Consiglio d'istituto), in
`GET/POST /school/refund-settings` (presidenza): `partialAllowed` (rimborso anche parziale, sì
all'inizio, per le spese di un viaggio già sostenute) e `transferReferenceRequired` (no
all'inizio). Da verificare: se il rimborso debba passare dal partner tecnologico (storno o
rimborso pagoPA) invece che da un bonifico, e se serva un numero di protocollo o un mandato di
pagamento collegato.
```

## `docs/devlog.md` line

```markdown
- 2026-11-08 — PAG-6: rimborso di un avviso pagato (`POST payment-notices/:id/refund`, una volta,
  stato `refunded` con il pagamento che resta, `refundedCents` nel riepilogo), scelte della scuola
  in `/school/refund-settings` (parziale sì, riferimento del bonifico no all'inizio), pulsante
  «Rimborso» in Pagamenti e blocco in Parametri. Dominio: `checkRefund` (+4 test). Migrazione da
  generare (colonne `refund_*`, due colonne su `schools`, funzione di guardia sostituita):
  `INTEGRATION-NOTES.md`. E2e `pag-6.e2e.test.ts` attiva (2 casi), da far girare con il database.
```

## `docs/gaps.md`

Mark PAG-6 done (the card says «Fatto il 8/11»).

## Open / «Da verificare»

- **Da verificare (legale/contabile):** the refund is modelled as a bank transfer by the school,
  outside pagoPA, as the e2e spec says. If a partner offers refunds through pagoPA (storno), a
  `refund()` method on `PaymentGateway` would be needed; not added. The fake driver is untouched:
  the e2e uses its `simulate-payment` to pay before refunding.
- **Da verificare:** whether a refund needs a protocol number or a link to the mandato di
  pagamento of the school's accounting; not modelled.
- **Da verificare:** defaults of the school's choice (`partialAllowed: true`,
  `transferReferenceRequired: false`) follow no law; they are the register's suggestion.
- PAG-3 (parallel card) uses `/school/payment-settings` for the creditor's data; refunds use a
  separate group `/school/refund-settings` to avoid a conflict. They may be merged later if the
  human prefers one block.
- The e2e at `apps/web/e2e/admin.e2e.ts` («parametri: la presidenza sceglie come si rimborsano i
  pagamenti») was not run here (needs the dev stack).
- `Rimborso` dialog in `/segreteria/pagamenti` reads `/school/refund-settings` to show the amount
  field and to mark the reference as required; the API decides.
