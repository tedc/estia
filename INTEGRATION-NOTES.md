# PROT-5 — Registro di protocollo di emergenza: note per l'integrazione

Branch card/prot-5. Nessun database toccato: lo schema Drizzle è cambiato, la migrazione va
generata (`pnpm --filter @registro/db db:generate`) e confrontata con l'SQL qui sotto; poi la
migrazione RLS a mano, come `packages/db/drizzle/0142_availability_types_rls.sql`.

## SQL atteso (migrazione 1: schema)

```sql
ALTER TABLE "schools" ADD COLUMN "emergency_protocol_prefix" text DEFAULT 'E' NOT NULL;
ALTER TABLE "schools" ADD COLUMN "emergency_protocol_numbering" text DEFAULT 'year' NOT NULL;
ALTER TABLE "schools" ADD COLUMN "emergency_protocol_openers" role[] DEFAULT '{principal}' NOT NULL;
ALTER TABLE "schools" ADD CONSTRAINT "schools_emergency_protocol_check" CHECK (
  "schools"."emergency_protocol_prefix" ~ '^[A-Z][A-Z0-9]{0,5}$'
  and "schools"."emergency_protocol_numbering" in ('year', 'register')
  and cardinality("schools"."emergency_protocol_openers") >= 1
  and "schools"."emergency_protocol_openers" <@ '{principal,dsga}'::role[]);

CREATE TABLE "protocol_emergency_registers" (
  "id" text PRIMARY KEY NOT NULL,
  "school_id" text NOT NULL REFERENCES "schools"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "year" smallint NOT NULL,
  "number" integer NOT NULL,
  "prefix" text NOT NULL,
  "numbering" text NOT NULL,
  "reason" text NOT NULL,
  "started_at" timestamp with time zone NOT NULL,
  "opened_by" text NOT NULL REFERENCES "users"("id"),
  "ended_at" timestamp with time zone,
  "closed_at" timestamp with time zone,
  "closed_by" text REFERENCES "users"("id"),
  CONSTRAINT "protocol_emergency_registers_school_id_id_unique" UNIQUE ("school_id", "id"),
  CONSTRAINT "protocol_emergency_registers_number_check" CHECK ("number" > 0),
  CONSTRAINT "protocol_emergency_registers_year_check"
    CHECK ("year" = extract(year from "started_at" at time zone 'Europe/Rome')),
  CONSTRAINT "protocol_emergency_registers_prefix_check"
    CHECK ("prefix" ~ '^[A-Z][A-Z0-9]{0,5}$' and "numbering" in ('year', 'register')),
  CONSTRAINT "protocol_emergency_registers_reason_check" CHECK (btrim("reason") <> ''),
  CONSTRAINT "protocol_emergency_registers_closed_check" CHECK (
    ("closed_at" is null and "closed_by" is null and "ended_at" is null)
    or ("closed_at" is not null and "closed_by" is not null and "ended_at" >= "started_at"))
);
CREATE UNIQUE INDEX "protocol_emergency_registers_number_unique"
  ON "protocol_emergency_registers" ("school_id", "year", "number");
CREATE UNIQUE INDEX "protocol_emergency_registers_open_unique"
  ON "protocol_emergency_registers" ("school_id") WHERE "closed_at" is null;

CREATE TABLE "protocol_emergency_entries" (
  "id" text PRIMARY KEY NOT NULL,
  "school_id" text NOT NULL REFERENCES "schools"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "register_id" text NOT NULL,
  "year" smallint NOT NULL,
  "number" integer NOT NULL,
  "registered_at" timestamp with time zone NOT NULL,
  "registered_by" text NOT NULL REFERENCES "users"("id"),
  "direction" "protocol_direction" NOT NULL,
  "correspondent" text NOT NULL,
  "subject" text NOT NULL,
  "class_id" text NOT NULL,
  "sender_reference" text,
  "sender_date" date,
  "document_sha256" text,
  CONSTRAINT "protocol_emergency_entries_school_id_id_unique" UNIQUE ("school_id", "id"),
  CONSTRAINT "protocol_emergency_entries_number_check" CHECK ("number" > 0),
  CONSTRAINT "protocol_emergency_entries_correspondent_check" CHECK (btrim("correspondent") <> ''),
  CONSTRAINT "protocol_emergency_entries_subject_check" CHECK (btrim("subject") <> ''),
  CONSTRAINT "protocol_emergency_entries_sender_check" CHECK (
    "direction" = 'incoming' or ("sender_reference" is null and "sender_date" is null)),
  CONSTRAINT "protocol_emergency_entries_sha256_check"
    CHECK ("document_sha256" is null or "document_sha256" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "protocol_emergency_entries_register_fk" FOREIGN KEY ("school_id", "register_id")
    REFERENCES "protocol_emergency_registers"("school_id", "id"),
  CONSTRAINT "protocol_emergency_entries_class_fk" FOREIGN KEY ("school_id", "class_id")
    REFERENCES "protocol_classes"("school_id", "id")
);
CREATE UNIQUE INDEX "protocol_emergency_entries_number_unique"
  ON "protocol_emergency_entries" ("register_id", "number");
CREATE INDEX "protocol_emergency_entries_year_idx"
  ON "protocol_emergency_entries" ("school_id", "year");

ALTER TABLE "protocol_entries" ADD COLUMN "emergency_entry_id" text;
ALTER TABLE "protocol_entries" ADD CONSTRAINT "protocol_entries_emergency_fk"
  FOREIGN KEY ("school_id", "emergency_entry_id")
  REFERENCES "protocol_emergency_entries"("school_id", "id");
CREATE UNIQUE INDEX "protocol_entries_emergency_unique"
  ON "protocol_entries" ("emergency_entry_id") WHERE "emergency_entry_id" is not null;
```

Nota: il trigger esistente su `protocol_entries` (numero successivo, migrazione del protocollo
del 21/10) non cambia: la colonna nuova è scritta solo in INSERT. Controllare che nessun trigger
«immutabile» su `protocol_entries` elenchi le colonne in modo da rifiutare la nuova.

## SQL atteso (migrazione 2: RLS e grant, a mano)

```sql
-- RLS and grants for the emergency protocol register (PROT-5): registers are closed once
-- (end, who, when), entries never change nor are deleted; the ordinary entry carries the link.
SELECT registro_enable_tenant_rls('protocol_emergency_registers'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('protocol_emergency_entries'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON protocol_emergency_registers TO registro_app;--> statement-breakpoint
GRANT UPDATE (ended_at, closed_at, closed_by) ON protocol_emergency_registers TO registro_app;--> statement-breakpoint
GRANT SELECT, INSERT ON protocol_emergency_entries TO registro_app;--> statement-breakpoint
GRANT UPDATE (emergency_protocol_prefix, emergency_protocol_numbering, emergency_protocol_openers) ON schools TO registro_app;
```

`protocol_entries` non ha bisogno di grant nuovi (`emergency_entry_id` si scrive all'INSERT).
Il trigger `guard_protocol_number` di `protocol_entries` (0079) vale anche per le registrazioni
riportate: l'API le numera sotto lo stesso lock dell'anno, quindi lo rispetta. Facoltativo: un
trigger gemello sui numeri di emergenza (successivo per `(school_id, year)` se il registro ha
`numbering = 'year'`, per `register_id` se `register`); oggi li garantiscono il lock per scuola
dell'API e l'indice unico per registro. Facoltativo: un trigger che rifiuti di riaprire un registro chiuso (`closed_at` da non nullo a
nullo), come quello che rifiuta di togliere un annullamento (migrazione 0003); oggi lo impedisce
solo l'API.

Test da far girare con il database: `packages/db/src/protocol-emergency.test.ts`,
`apps/api/src/protocol/prot-5.e2e.test.ts` (tolto lo skip), `apps/api/src/protocol/protocol.e2e.test.ts`
(i permessi negati restano verdi), gli e2e web in `apps/web/e2e/admin.e2e.ts` («protocollo: il
registro di emergenza…», «parametri: il dirigente sceglie come si numera il registro di emergenza»).

## Voce per `docs/decisions.md`

```markdown
## 2026-11-08: registro di protocollo di emergenza (PROT-5)

**Decisione.** Quando il protocollo informatico non si può usare (DPR 445/2000, art. 63), chi
risponde del servizio apre un registro di emergenza (`POST /protocol/emergency-registers`) con la
causa e la data e l'ora d'inizio dell'interruzione: l'apertura è l'autorizzazione e resta in
`audit_log`. Uno solo aperto alla volta per scuola. La segreteria registra i documenti con un
numero di emergenza proprio e la data e l'ora scritte nel registro, tra l'inizio dell'interruzione
e adesso; le registrazioni non si modificano. Alla chiusura, con la data e l'ora di fine, ogni
registrazione riceve nell'ordine il numero successivo del protocollo ordinario, nella stessa
transazione e sotto il lock dell'anno, e il protocollo ordinario conserva il collegamento
(`protocol_entries.emergency_entry_id`, `emergencySignature` in lettura): art. 63, c. 5. La data
della registrazione ordinaria è quella del riporto; quella di emergenza resta nel registro di
emergenza. Una classe del titolario ritirata nel frattempo non impedisce il riporto.

Scelte della scuola (`POST school/emergency-protocol-settings`, le scrive il dirigente): il prefisso dei
numeri (`E` all'inizio), la numerazione (`year`: una sola per tutti i registri dell'anno,
all'inizio, perché il c. 3 vuole che la sequenza identifichi ogni documento anche dopo più
interruzioni; `register`: ogni registro riparte da 1 e il numero del registro entra nella
segnatura, «E2-0000001/2026»), chi apre e chiude (`principal`, all'inizio; anche `dsga`). Ogni
registro tiene il prefisso e la numerazione con cui è stato aperto.

**Perché.** È un obbligo della norma per ogni AOO; senza, un guasto ferma il protocollo o porta a
registrazioni senza numero. Prefisso e numerazione dipendono dal manuale di gestione della scuola.

**Da verificare.** Il formato del numero di emergenza previsto dal manuale di gestione della
scuola (prefisso, numero del registro); se il responsabile del servizio è solo il dirigente o
anche il DSGA; se le registrazioni di emergenza vadano anche nel registro giornaliero del giorno
del riporto con il numero di emergenza (oggi il CSV giornaliero mostra solo il numero ordinario).
```

## Riga per `docs/devlog.md`

```markdown
- 2026-11-08 — PROT-5: registro di protocollo di emergenza (DPR 445/2000, art. 63). Due tabelle
  nuove (`protocol_emergency_registers`, `protocol_emergency_entries`) e `protocol_entries.emergency_entry_id`;
  `/protocol/emergency-registers` apre, registra e alla chiusura riporta in ordine nel protocollo
  ordinario; prefisso, numerazione (anno o registro) e chi autorizza sono parametri della scuola
  (`POST school/emergency-protocol-settings`, blocco in «Parametri»); blocco «Registro di emergenza» in
  `/segreteria/protocollo`. Test di dominio verdi; test del database, e2e dell'API e del web scritti,
  da far girare dopo la migrazione (da generare: vedi `INTEGRATION-NOTES.md` del branch).
```

## Per `docs/gaps.md`

PROT-5 chiusa (la scheda è segnata «Fatto il 8/11»).

## Rimasto aperto

- Annullare una registrazione di emergenza prima della chiusura: non c'è (si annulla quella
  ordinaria dopo il riporto, con `POST protocol/entries/:id/cancel`).
- Allegato e riservatezza nel registro di emergenza: non ci sono; si registra l'impronta e il file
  si allega alla registrazione ordinaria dopo la chiusura (l'impronta deve coincidere).
- Il CSV del registro giornaliero non ha una colonna per il numero di emergenza (vedi «Da verificare»).
- Registro di emergenza tenuto su carta e trascritto dopo: oggi si trascrive con
  `POST …/entries` indicando la data e l'ora del registro cartaceo; una stampa del registro di
  emergenza per tenerlo su carta non c'è.
- Un trigger del database che rifiuti la riapertura di un registro chiuso (vedi sopra).
- `docs/compliance/` e il confronto con i concorrenti, se elencano il registro di emergenza come
  mancante, vanno aggiornati.
