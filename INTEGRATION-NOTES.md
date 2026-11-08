# INTEGRATION-NOTES — PERS-11 (certificati di servizio e dichiarazioni del personale)

Branch card/pers-11. Nessun database toccato: la migrazione va generata e rivista
dall'integratore (`pnpm --filter @registro/db db:generate`, poi confronto con l'SQL qui sotto),
quindi i test con database (`packages/db/src/staff-certificates.test.ts`,
`apps/api/src/staff-records/pers-11.e2e.test.ts`) vanno lanciati con le variabili di test.

## SQL necessario

Due migrazioni, nella numerazione libera dopo `0181` (per esempio `0182`/`0183`).

### 0182_staff_certificates.sql (schema, da `drizzle-kit generate`)

```sql
ALTER TYPE "public"."staff_request_kind" ADD VALUE 'certificate';--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'staff_certificate';--> statement-breakpoint
CREATE TYPE "public"."staff_certificate_form" AS ENUM('digital', 'paper');--> statement-breakpoint
CREATE TYPE "public"."staff_certificate_kind" AS ENUM('service', 'declaration');--> statement-breakpoint
CREATE TABLE "staff_certificates" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" text NOT NULL,
	"kind" "staff_certificate_kind" NOT NULL,
	"form" "staff_certificate_form" NOT NULL,
	"title" text NOT NULL,
	"purpose" text,
	"content" jsonb NOT NULL,
	"request_id" text,
	"protocol_entry_id" text NOT NULL,
	"storage_key" text,
	"document_sha256" text,
	"issued_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "staff_certificates_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "staff_certificates_title_check" CHECK (btrim("staff_certificates"."title") <> ''),
	CONSTRAINT "staff_certificates_content_check" CHECK (jsonb_typeof("staff_certificates"."content") = 'object'),
	CONSTRAINT "staff_certificates_form_check" CHECK (("staff_certificates"."form" = 'digital' and "staff_certificates"."storage_key" is not null and "staff_certificates"."document_sha256" ~ '^[0-9a-f]{64}$') or ("staff_certificates"."form" = 'paper' and "staff_certificates"."storage_key" is null and "staff_certificates"."document_sha256" is null))
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_certificate_policy" jsonb;--> statement-breakpoint
ALTER TABLE "staff_certificates" ADD CONSTRAINT "staff_certificates_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_certificates" ADD CONSTRAINT "staff_certificates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_certificates" ADD CONSTRAINT "staff_certificates_issued_by_users_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_certificates" ADD CONSTRAINT "staff_certificates_protocol_fk" FOREIGN KEY ("school_id","protocol_entry_id") REFERENCES "public"."protocol_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_certificates" ADD CONSTRAINT "staff_certificates_request_fk" FOREIGN KEY ("school_id","request_id") REFERENCES "public"."staff_requests"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "staff_certificates_user_idx" ON "staff_certificates" USING btree ("user_id");
```

`schools.staff_certificate_policy` è nullable senza default: `null` = la proposta del registro
(`DEFAULT_STAFF_CERTIFICATE_POLICY` in `packages/domain/src/staff-certificates.ts`), che è il
comportamento iniziale. I due `ADD VALUE` non vanno usati nella stessa transazione: nessuna riga
della migrazione li usa.

### 0183_staff_certificates_rls.sql (a mano, sul modello di 0142/0176)

```sql
-- RLS, grants and guards for the certificates of the personnel (0182, PERS-11): issued once,
-- then only cancelled with a reason. The school's choices are a column of schools, changed by
-- the presidenza. staff_requests keeps its grants: issuing a certificate answers a `certificate`
-- request with status, decided_by, decided_at and decision_protocol_entry_id (0083).
SELECT registro_enable_tenant_rls('staff_certificates'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON staff_certificates TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON staff_certificates TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON staff_certificates FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (staff_certificate_policy) ON schools TO registro_app;
```

## Voce per docs/decisions.md

```markdown
### 2026-11-08 — Certificati e dichiarazioni del personale: documento informatico o carta, sceglie la scuola (PERS-11)

Dal fascicolo la segreteria del personale rilascia il certificato di servizio (periodi, qualifica,
rapporto, classe di concorso e, se la scuola vuole, ore settimanali e part time, presi dalla storia
dello stato giuridico) e le dichiarazioni dai modelli della scuola, con segnaposto riempiti dal
fascicolo. Ognuno è registrato a protocollo in uscita, riservato alla persona, entra nel fascicolo
personale e arriva alla persona con la notifica `staff_certificate` (solo l'id). Il personale lo
chiede dallo sportello con il tipo nuovo `certificate`, che non decide nessuno: lo evade la
segreteria rilasciando il documento, e la richiesta diventa accolta con il protocollo del
certificato.

Niente è fisso nel codice: il gruppo `STAFF_CERTIFICATES` (`schools.staff_certificate_policy`,
`GET/POST /school/staff-certificate-settings`, blocco in Parametri, lo cambia la presidenza)
sceglie la forma (`digital` all'inizio: il PDF è l'originale, salvato una volta nello storage con
la sua impronta SHA-256; `paper`: il PDF si stampa e si firma a mano, e si ristampa uguale da
`content`), se la segreteria può usare l'altra forma, chi firma (dirigente o DSGA), le parole al
posto della firma sul documento informatico, se riportare le ore, la classe del titolario
(`VII.2` all'inizio) e i modelli. Il registro non firma digitalmente: una scuola che firma con un
suo strumento lo dice nelle parole al posto della firma. La dicitura dell'art. 40, c. 02, DPR
445/2000 è di legge e sta nel dominio (`PRIVATE_USE_NOTICE`).

Ogni certificato tiene ciò che ha stampato (`content`): una variazione successiva dello stato
giuridico non lo cambia. Il testo di una dichiarazione resta fuori da `audit_log` (tipo, forma,
protocollo, impronta sì). L'impronta resta su `staff_certificates`, non su
`protocol_entries.document_sha256`: il PDF riporta il numero di protocollo, che si conosce solo
dopo la registrazione, e la riga di protocollo non si aggiorna.
```

## Riga per docs/devlog.md

```markdown
- 2026-11-08 · PERS-11: certificati di servizio e dichiarazioni dal fascicolo (`staff_certificates`, `scf_`), PDF informatico con impronta o su carta da firmare come sceglie la scuola (`STAFF_CERTIFICATES`, `schools.staff_certificate_policy`, blocco in Parametri), protocollo in uscita riservato, fascicolo, notifica `staff_certificate`; tipo `certificate` dello sportello evaso dalla segreteria («Certificati richiesti» in Ferie e permessi). Test: dominio 548 (nuovi in `staff-certificates.test.ts`), db e API e2e scritti ma saltati senza database (`staff-certificates.test.ts`, `pers-11.e2e.test.ts`). Migrazioni 0182-0183 da generare.
```

## Per docs/gaps.md

- PERS-11 chiusa (scheda segnata in `docs/tasks/PERS-11.md`).

## Da verificare

- **Parole al posto della firma sul documento informatico**: il default è «Firma autografa
  sostituita a mezzo stampa ai sensi dell’art. 3, comma 2, del D.Lgs. 39/1993». Per un documento
  informatico della PA il CAD (artt. 20, 23-ter) può volere la firma digitale o un sigillo
  elettronico qualificato: da verificare con un esperto; intanto è un parametro della scuola.
- **Dicitura dell'art. 40, c. 02, DPR 445/2000**: stampata su tutti i certificati e le
  dichiarazioni. Verificare se le dichiarazioni (non certificati) devono riportarla sempre.
- **Classe del titolario**: `VII.2 Carriera` all'inizio (anche per la richiesta in entrata del tipo
  `certificate`, invece di `VII.4 Assenze`). Parametro della scuola.
- **Imposta di bollo**: il registro non la gestisce (né marca né esenzione); l'uso è un testo
  libero stampato. Da valutare con la segreteria.
- **Chi rilascia**: chi ha `staff.admin`, senza chiedere `protocol.register` (come lo sportello che
  protocolla le domande da sé). Verificare se la scuola vuole legare il rilascio a chi protocolla.

## Aperto

- L'annullamento di un certificato non annulla la sua registrazione di protocollo: si annulla dal
  protocollo (`POST protocol/entries/:id/cancel`), come per gli altri atti.
- Il PDF di un certificato annullato si scarica ancora (senza la scritta «annullato»).
- Nessun test e2e della webapp (`apps/web/e2e/admin.e2e.ts`) per il blocco in Parametri e il
  rilascio dal fascicolo: da aggiungere con il database di sviluppo.
- La firma digitale dentro il registro (PAdES con il certificato del dirigente) non c'è: è una
  scheda nuova, se serve.
- Il gruppo `STAFF_CERTIFICATES` non è nella lista di `criteria.e2e.test.ts` (in lettura ha anche
  `defaults`): lo prova `pers-11.e2e.test.ts`.
