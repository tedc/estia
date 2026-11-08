# PROT-1 — note per l'integrazione

Ramo card/prot-1. Registro giornaliero di protocollo inviato in conservazione.
Nessuna migrazione è stata generata: va generata dall'integratore con `pnpm db:generate` (schema
Drizzle già aggiornato in `packages/db/src/schema/protocol.ts` e `schools.ts`), poi controllata
contro l'SQL qui sotto, più la migrazione RLS scritta a mano.

## Migrazione 1 (generata): `0192_protocol_preservations.sql`

Atteso, più o meno:

```sql
CREATE TABLE "protocol_preservations" (
  "id" text PRIMARY KEY NOT NULL,
  "school_id" text NOT NULL REFERENCES "schools"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "date" date NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "sha256" text NOT NULL,
  "entry_count" integer NOT NULL,
  "channel" text NOT NULL,
  "package_id" text,
  "failure_reason" text,
  "attempts" integer DEFAULT 0 NOT NULL,
  "last_attempt_at" timestamp with time zone,
  "sent_at" timestamp with time zone,
  "requested_by" text NOT NULL REFERENCES "users"("id"),
  CONSTRAINT "protocol_preservations_school_id_id_unique" UNIQUE("school_id","id"),
  CONSTRAINT "protocol_preservations_status_check" CHECK ("status" in ('pending', 'sent', 'failed')),
  CONSTRAINT "protocol_preservations_sha256_check" CHECK ("sha256" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "protocol_preservations_count_check" CHECK ("entry_count" >= 0 and "attempts" >= 0),
  CONSTRAINT "protocol_preservations_channel_check" CHECK (btrim("channel") <> ''),
  CONSTRAINT "protocol_preservations_sent_check" CHECK (("status" = 'sent') = ("sent_at" is not null and "package_id" is not null)),
  CONSTRAINT "protocol_preservations_failed_check" CHECK (("status" = 'failed') = ("failure_reason" is not null))
);
CREATE UNIQUE INDEX "protocol_preservations_date_unique" ON "protocol_preservations" ("school_id","date");

ALTER TABLE "schools" ADD COLUMN "preservation_mode" text DEFAULT 'service' NOT NULL;
ALTER TABLE "schools" ADD COLUMN "preservation_sends_empty_days" boolean DEFAULT true NOT NULL;
ALTER TABLE "schools" ADD COLUMN "preservation_deadline_days" smallint DEFAULT 1 NOT NULL;
ALTER TABLE "schools" ADD CONSTRAINT "schools_preservation_check"
  CHECK ("preservation_mode" in ('service', 'manual') and "preservation_deadline_days" between 1 and 10);
```

## Migrazione 2 (a mano): `0193_protocol_preservations_rls.sql`

```sql
-- PROT-1: one delivery of the daily register per school and day. Never deleted; the app updates
-- only the outcome (and, on a retry, the fingerprint and count of the register sent again). The
-- school's way of preserving is a column of schools, changed by the presidenza or the DSGA.
SELECT registro_enable_tenant_rls('protocol_preservations'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON protocol_preservations TO registro_app;--> statement-breakpoint
GRANT UPDATE (status, sha256, entry_count, channel, package_id, failure_reason, attempts, last_attempt_at, sent_at) ON protocol_preservations TO registro_app;--> statement-breakpoint
GRANT UPDATE (preservation_mode, preservation_sends_empty_days, preservation_deadline_days) ON schools TO registro_app;
```

Test che la verificano: `packages/db/src/protocol-preservations.test.ts` (RLS, indice unico,
colonne aggiornabili, `permission denied` su `date`, `requested_by` e DELETE, vincoli di stato),
`apps/api/src/protocol/prot-1.e2e.test.ts` (tolto lo skip, più due casi: scelte della scuola e
versamento a mano dopo un rifiuto), `apps/api/src/school-settings/criteria.e2e.test.ts`
(`preservation-settings`), `apps/web/e2e/admin.e2e.ts` (due test: protocollo e parametri).

## Voce per `docs/decisions.md` (2026-11-08)

```markdown
### 2026-11-08 — Registro giornaliero di protocollo in conservazione (PROT-1)

**Contesto.** Il registro giornaliero di protocollo va trasmesso al sistema di conservazione entro
la giornata lavorativa successiva (DPCM 3 dicembre 2013, art. 7, c. 5). Il conservatore cambia da
scuola a scuola (accreditato, del ministero, di una rete) e molte scuole oggi lo versano a mano sul
portale del conservatore.

**Decisione.** Un invio per scuola e giorno (`protocol_preservations`, unico su `school_id, date`)
con l'impronta del CSV inviato, il canale e l'esito (`pending`, `sent`, `failed`). Il registro parla
con il conservatore attraverso `PreservationGateway` (`apps/api/src/protocol/preservation-gateway.ts`), come
pagoPA e la PEC: c'è solo il driver finto (`PRESERVATION_DRIVER=fake`, pacchetti `FAKE-…`, rifiuto
simulato con `simulateRefusal`), rifiutato in produzione, dove il valore predefinito è `none`. La
chiamata al conservatore avviene fuori dalla transazione: prima la riga `pending`, poi l'esito; il
driver vero deve usare l'id dell'invio come chiave di idempotenza. Un invio rifiutato si rimanda
sulla stessa riga (`retry`), un invio riuscito non cambia più; ogni passo è in `audit_log`.
Ibrido carta/digitale: con `packageId` la segreteria registra un versamento fatto a mano sul
portale del conservatore (anche quando il servizio non risponde). Le scelte sono della scuola
(`GET/POST /school/preservation-settings`, presidenza e DSGA): `mode` (`service` dal registro, `manual` a
mano; all'inizio `service`), `sendsEmptyDays` (all'inizio sì) e `deadlineWorkingDays` (all'inizio
1, contati dal lunedì al venerdì senza le festività nazionali). Al conservatore va il registro
intero, anche il contenuto delle registrazioni riservate.

**Alternative scartate.** Chiamare il conservatore dentro la transazione (un commit fallito dopo
un'accettazione lascerebbe un pacchetto senza traccia); una riga per tentativo (i tentativi sono
in `audit_log`, la tabella resta una riga per giorno, quella che si legge).
```

## Riga per `docs/devlog.md`

```markdown
- PROT-1: registro giornaliero di protocollo in conservazione. `POST protocol/preservations` (un
  giorno passato, una volta: `register_day_not_over`, 409 `already_exists`), `…/:id/retry`,
  `GET protocol/preservations`, `GET …/due` (giorni da inviare con scadenza); tabella
  `protocol_preservations` (migrazioni 0192–0193); `PreservationGateway` con il solo driver finto
  (`PRESERVATION_DRIVER`, `none` in produzione); versamento a mano con `packageId`; parametri della
  scuola `GET/POST /school/preservation-settings` (modo, giorni vuoti, giorni lavorativi) con il blocco in
  Parametri e il blocco «Conservazione» nel Protocollo. Aperti: il conservatore vero, l'invio
  automatico del giorno dopo dal worker, il pacchetto di versamento con i metadati AgID.
```

## Da verificare

- **Sabato lavorativo.** La scadenza conta i giorni lavorativi dal lunedì al venerdì senza le
  festività nazionali (`preservationDeadline` in `packages/domain/src/preservation.ts`). Molte
  segreterie lavorano anche il sabato e il santo patrono non è contato: se serve, il calendario
  della segreteria diventa un altro parametro della scuola.
- **Giorni senza registrazioni.** Se il registro di un giorno vuoto vada comunque versato dipende
  dal manuale di gestione della scuola e dal conservatore: è un parametro, all'inizio «sì».
- **Registrazioni riservate.** Al conservatore va il registro intero (anche oggetto e
  corrispondente delle riservate): l'impronta coincide con quella che legge il responsabile del
  protocollo, non con quella della segreteria quando ci sono riservate. Da confermare con il DPO e
  il manuale di conservazione; in alternativa si conserva la versione con le riservate oscurate.
- **Formato del pacchetto.** Oggi si invia il CSV con la sua impronta; il pacchetto di versamento
  con i metadati delle Linee guida AgID 2021 (allegato 5) lo definisce il driver vero.
- **Chi cambia i parametri.** La presidenza e chi ha `protocol.cancel` (dirigente, DSGA): da
  confermare.

## Lasciato aperto

- Il driver del conservatore vero (all'umano: scelta del conservatore, contratto, credenziali).
- L'invio automatico il giorno dopo dal worker (`apps/api/src/worker.ts`) per le scuole in modo
  `service`: oggi la segreteria preme «Invia» nel blocco «Conservazione»; il blocco mostra i
  registri scaduti. Una scheda nuova in `docs/tasks/` andrebbe aperta dall'integratore.
- Un invio rimasto `pending` (processo interrotto dopo la richiesta) si rimanda con `retry`.
- Le variabili nuove: `PRESERVATION_DRIVER` (in `.env.example`; da aggiungere in
  `docs/development.md` se lì sono elencate).
