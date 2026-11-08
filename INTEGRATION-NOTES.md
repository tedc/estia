# INTEGRATION-NOTES — HYB-3 (circolari: presa visione e adesione su carta)

Ramo card/hyb-3, costruito sopra card/hyb-1 (unito con `git merge card/hyb-1`: le note di HYB-1
sono in fondo a questo file, invariate). Scheda: `docs/tasks/HYB-3.md`.

## SQL (migrazione nuova, da generare e rivedere)

Schema Drizzle cambiato: `packages/db/src/schema/communications.ts` (tabella
`communication_paper_reads`, colonna `communication_adhesions.recorded_by`),
`packages/db/src/schema/schools.ts` (due colonne), enum `attachment_owner_kind` (valore
`circular_sheet`, da `packages/contracts/src/attachments.ts`). Con
`pnpm --filter @registro/db db:generate --name hyb_3_circulars_on_paper` deve uscire questo
(controllare nomi e ordine), poi un secondo file a mano per RLS e permessi.

```sql
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'circular_sheet';--> statement-breakpoint
CREATE TABLE "communication_paper_reads" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"communication_id" text NOT NULL,
	"user_id" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "communication_paper_reads_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
ALTER TABLE "communication_adhesions" ADD COLUMN "recorded_by" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "circular_acknowledgement" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "circular_adhesion" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "communication_paper_reads" ADD CONSTRAINT "communication_paper_reads_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "communication_paper_reads" ADD CONSTRAINT "communication_paper_reads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "communication_paper_reads" ADD CONSTRAINT "communication_paper_reads_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "communication_paper_reads" ADD CONSTRAINT "communication_paper_reads_communication_fk" FOREIGN KEY ("school_id","communication_id") REFERENCES "public"."communications"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "communication_paper_reads" ADD CONSTRAINT "communication_paper_reads_recipient_fk" FOREIGN KEY ("communication_id","user_id") REFERENCES "public"."communication_recipients"("communication_id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "communication_adhesions" ADD CONSTRAINT "communication_adhesions_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "communication_paper_reads_standing_unique" ON "communication_paper_reads" USING btree ("school_id","communication_id","user_id") WHERE "communication_paper_reads"."cancelled_at" is null;
```

Secondo file (RLS, permessi, guardia), sul modello di `0193_substitution_signatures_rls.sql` e
`0142_availability_types_rls.sql`:

```sql
-- RLS, grants and guards for circulars between paper and register (HYB-3): «firmato sul foglio»
-- is written once and only cancelled, with a reason; adhesions on paper are added like the
-- register's (communication_adhesions already has SELECT, INSERT only: recorded_by is covered).
-- The school's choice is two columns of schools.
SELECT registro_enable_tenant_rls('communication_paper_reads'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON communication_paper_reads TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON communication_paper_reads TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON communication_paper_reads FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (circular_acknowledgement, circular_adhesion) ON schools TO registro_app;
```

Nota: `GRANT SELECT, INSERT ON communication_adhesions` (0073) è a livello di tabella, quindi
copre già la colonna nuova `recorded_by`; nessun `GRANT UPDATE` su `communication_adhesions`
(restano solo aggiunte). Il valore d'enum nuovo va nella sua istruzione (come in 0192).

Test da far girare con il database: `packages/db/src/circular-paper.test.ts` (RLS, indice
parziale, niente UPDATE/DELETE, chiavi esterne della stessa scuola e del destinatario, scelta della
presidenza) e `apps/api/src/communications/hyb-3.e2e.test.ts` (presa visione su carta, adesione
allo sciopero su carta, annullamento con motivo, conteggi, sollecito, sola carta, solo registro,
allegato `circular_sheet`). Cambiato anche `publish-policy.e2e.test.ts`: la risposta di
`GET /school/communication-settings` ha in più `circularAcknowledgement` e `circularAdhesion`.

## Cosa è entrato

- Dominio `packages/domain/src/circular-paper.ts` (+ test): `CircularPaperPolicy`,
  `DEFAULT_CIRCULAR_PAPER_POLICY` (entrambi `both`), `readProgress` (sopra `actProgress`; una
  comunicazione semplice resta solo registro), `checkRegisterRead` (`read_on_paper`),
  `checkPaperRead` (sopra `checkPaperRecord`: `not_a_circular`, `communication_withdrawn`,
  `already_read`, `already_marked`, `paper_not_used`), `checkRegisterAdhesion`
  (`adhesion_on_paper`), `checkPaperAdhesion`, `readCounts`, `toRemind`, `adhesionsByChannel`,
  `circularSheetLayout`. Prefisso id nuovo `communicationPaperRead: 'cpr'`.
- Contratti: `CommunicationSettingsSchema` + `circularAcknowledgement`/`circularAdhesion`
  (facoltativi in ingresso: un client vecchio che non li manda li lascia come sono);
  `CommunicationSchema` + `readOnPaperAt`, `askRead`, `adhesion.inRegister` (facoltativi);
  `ReceiptsSchema` + `readInRegister`, `readOnPaper`, `channel`, per destinatario `paperRecord` e
  `where`; `AdhesionsSchema` + `channel`, `byChannel`, `where`, `recordedBy`; nuovi
  `PaperReadsRequestSchema`, `PaperReadsResultSchema`, `PaperAdhesionsRequestSchema`, `PaperAdhesionsResultSchema`, `CircularSheetSchema`;
  `ATTACHMENT_OWNER_KINDS` + `circular_sheet`.
- API: `apps/api/src/communications/circular-paper.{ts,service.ts,controller.ts}` (registrati in
  `app.module.ts`): `GET communications/:id/sheet`, `POST communications/:id/paper-reads`,
  `POST communications/:id/paper-reads/:userId/cancel`, `POST communications/:id/paper-adhesions`;
  in `communications.service.ts` presa visione, elenco, receipts; in `circulars.service.ts`
  adesione dal registro, riepilogo adesioni, sollecito (non a chi ha firmato il foglio).
  `managed()` di `CircularsService` è diventata la funzione esportata `managedCommunication`.
  `apps/api/src/common/paper-records.ts` (HYB-1) ha un campo facoltativo `scope` in
  `PaperRecords`, per un atto con due colonne (circolare + destinatario); SUB-7 non cambia.
  Accesso agli allegati `circular_sheet` in `apps/api/src/attachments/owner-access.ts`.
  Azioni in `audit_log`: `communication.paper_read`, `communication.paper_read_cancel`,
  `communication.paper_adhesion`.
- Web: in `/segreteria/circolari` il blocco «Carta o registro» (`paper-settings-block.tsx`,
  presidenza), il pulsante «Foglio» e «Stampa il foglio firme» (`circular-sheet.tsx`, sopra
  `PrintPage` di HYB-1, che ha ora un `intro` facoltativo sopra la tabella per il testo della
  circolare), nella finestra «Presa visione» le spunte «firmato sul foglio», l'elenco con
  «Annulla» (motivo) e la scansione (`paper-records.tsx`); nella finestra «Adesioni» i conteggi
  registro/carta, l'etichetta «sul foglio» e la registrazione di una dichiarazione dal foglio. In
  `/comunicazioni/[id]` «Firmata sul foglio» e, con la sola carta, niente pulsanti di presa
  visione e adesione (un avviso dice di firmare il foglio). In `/comunicazioni` e nell'area
  famiglia la firma su carta conta come letta. Test `circular-sheet.test.tsx`.
- Documenti: `docs/api.md` (riga Comunicazioni), `docs/data-model.md`.

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Circolari tra carta e registro (HYB-3)

La presa visione di una circolare e l'adesione che chiede (uno sciopero) si danno nel registro o
sul foglio che gira in sala docenti o sta in portineria: la scuola sceglie per ciascuno dei due
passi `register`, `paper` o `both` (all'inizio `both`, gruppo `COMMUNICATIONS`, blocco in
`/segreteria/circolari`). Vale solo per le circolari numerate: le comunicazioni dei docenti alle
famiglie restano nel registro. «Firmato sul foglio» è una tabella sua
(`communication_paper_reads`, un destinatario alla volta, annullabile con motivo), non una
colonna di `communication_recipients`, perché la presa visione del registro (`read_at`) è scritta
una volta e protetta da trigger, e quella su carta deve potersi annullare. Chi ha già preso
visione nel registro non firma il foglio (la segreteria non può segnarlo). Le adesioni raccolte
su carta stanno in `communication_adhesions` come quelle del registro, con `recorded_by`: si
aggiungono, vale l'ultima; per uno sciopero le registra solo chi gestisce il personale
(`staff.admin`), come per leggerle. Il foglio stampato dice chi ha dichiarato nel registro, mai
che cosa. Con la sola carta il registro non chiede né presa visione né adesione e le rifiuta
(`read_on_paper`, `adhesion_on_paper`); il sollecito non va a chi ha firmato il foglio. La
scansione del foglio è un allegato `circular_sheet` della circolare, non pubblico ai destinatari.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — HYB-3: circolari tra carta e registro: la scuola sceglie dove si prende visione e
  si dichiara l'adesione (`circularAcknowledgement`, `circularAdhesion`, all'inizio `both`), foglio
  firme stampabile con le colonne dello sciopero, «firmato sul foglio» (`communication_paper_reads`,
  annullabile con motivo), adesioni raccolte su carta (`communication_adhesions.recorded_by`),
  riepiloghi divisi registro/carta, sollecito non a chi ha firmato, scansione `circular_sheet`.
  Migrazione da generare (schema + RLS). Test: dominio +9, web +2, db +4 e e2e +9 (con database).
```

## Aperto, da verificare

- **Da verificare** (scuola o norma): un'adesione raccolta su carta si registra anche dopo la
  scadenza (`adhesion_due_on`), perché il foglio è stato firmato prima e la segreteria lo inserisce
  dopo; quella del registro invece no. Se la scuola vuole lo stesso limite, è un parametro in più
  del gruppo `COMMUNICATIONS` (oppure una data del foglio, `signed_on`, da confrontare con la
  scadenza: vedi le note di HYB-1 sulla «data del foglio»).
- **Da verificare**: la firma sul foglio di chi ha già dichiarato l'adesione nel registro: il foglio
  lascia la riga con «dichiarata nel registro» e la segreteria può comunque registrare una nuova
  dichiarazione dal foglio (vale l'ultima, come nel registro). Se si vuole vietarlo, è un
  rifiuto in più in `checkPaperAdhesion`.
- Il blocco «Carta o registro» scrive l'intero gruppo `COMMUNICATIONS` (rilegge e rimanda anche
  le regole di pubblicazione). Il blocco di `/segreteria/parametri`
  (`communication-settings-block.tsx`) non manda i due campi nuovi: restano come sono, per il
  `write` parziale. Se l'umano preferisce un gruppo a sé (`CIRCULAR_PAPER`, rotta
  GET/POST circular-paper-settings sotto school), è uno spostamento piccolo.
- La lettura in classe (`class_events` `communication_read`) resta com'è e non conta come presa
  visione dei singoli: è un fatto della classe, non una firma.
- La pagina `/segreteria/circolari` non ha un test Playwright nuovo: da provare a mano la stampa
  (anteprima di Chrome) e la finestra «Presa visione» con la scuola di prova.
- `docs/gaps.md`: la riga di HYB-3 va segnata fatta dall'integratore.

---

# INTEGRATION-NOTES — HYB-1 (mattoni comuni dei flussi ibridi)

Ramo card/hyb-1. Scheda: `docs/tasks/HYB-1.md`.

## SQL

**Nessuna migrazione.** La scheda lo chiede («le tabelle restano per flusso»). La tabella di SUB-7
`substitution_paper_signatures` ora è scritta con `paperRecordColumns()` e `standingRecordIndex()`
(`packages/db/src/schema/columns.ts`), ma descrive le stesse colonne, la stessa chiave esterna
`substitution_paper_signatures_recorded_by_users_id_fk` e lo stesso indice parziale di 0192:
lo controlla `packages/db/src/paper-records.test.ts` (gira senza database). All'integrazione,
per scrupolo: `pnpm --filter @registro/db db:generate --name hyb_1_check` deve dire che non c'è
nulla da generare (se generasse qualcosa, non va unito: va corretto l'helper).

Il modello SQL per le tabelle di carta delle schede HYB-2…HYB-11 (ognuna la sua), da copiare:

```sql
CREATE TABLE "<flusso>_paper_records" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL REFERENCES "schools"("id"),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"<atto>_id" text NOT NULL,
	"recorded_by" text NOT NULL REFERENCES "users"("id"),
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "<flusso>_paper_records_school_id_id_unique" UNIQUE("school_id","id")
);
-- + sameSchool sull'atto, + indice unico parziale (school_id, <atto>_id) WHERE cancelled_at IS NULL
SELECT registro_enable_tenant_rls('<flusso>_paper_records'::regclass);
GRANT SELECT, INSERT ON <flusso>_paper_records TO registro_app;
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON <flusso>_paper_records TO registro_app;
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON <flusso>_paper_records FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
-- la scelta della scuola: ALTER TABLE schools ADD COLUMN "<flusso>_<passo>" text DEFAULT 'both' NOT NULL;
-- GRANT UPDATE ("<flusso>_<passo>") ON schools TO registro_app;
```

## Cosa è entrato

- Dominio `packages/domain/src/paper-or-register.ts`: `ACT_CHANNELS`/`ActChannel`, `inRegister`,
  `onPaper`, `paperInUse`, `actChannelOf(stored, fallback)`, `actProgress(trace, channel)`
  (`where`, `at`, `askInRegister`, `signOnPaper`), `checkPaperRecord(channels, { marked, refusal })`.
  `substitution-signatures.ts` (SUB-7) è riscritto sopra: `SIGNATURE_CHANNELS = ACT_CHANNELS`,
  `substitutionProgress` = due `actProgress`, `checkPaperSignature` = `checkPaperRecord` con
  `substitution_cancelled`; i suoi test non sono cambiati e sono verdi.
- Contratti `packages/contracts/src/paper-or-register.ts`: `ACT_CHANNELS`, `ActChannelSchema`,
  `PaperRecordSchema` (= `PaperSignatureSchema` di SUB-7), `ActProgressSchema`; controllo di
  allineamento con il dominio in `apps/api/src/common/vocabulary.test.ts`.
- API `apps/api/src/common/paper-records.ts`: `standingPaperRecords` (un'unica query per un
  elenco), `standingPaperRecord`, `requirePaperRecord` (codici stabili, messaggi del flusso),
  `cancelStandingPaperRecord` (annulla con motivo, 404 con il codice del flusso). SUB-7 li usa
  (`PAPER_SIGNATURES` in `apps/api/src/substitutions/signature-traces.ts`): stesse risposte,
  stessi codici, stesse righe di `audit_log`; lo coprono gli e2e già esistenti
  `apps/api/src/substitutions/sub-7.e2e.test.ts` (da far girare con il database).
- Web `apps/web/src/components/print-sheet.tsx`: `PrintSheet`, `PrintPage`, `printSheet()`,
  `signedInRegisterText`, `printedText`; CSS in `globals.css` (`@page sheet` A4 15 mm, solo per i
  fogli; intestazione e piè di pagina). Test del componente `print-sheet.test.tsx` (render in
  markup, senza browser: la configurazione di vitest della web ora prende anche `*.test.tsx` e
  l'alias `@`). Il foglio firme di `/segreteria/supplenze` lo usa.
- `AGENTS.md` §7: la regola dei flussi ibridi. Ricetta «Rendere ibrido un flusso» in
  `docs/contributing.md`; `docs/data-model.md`, `docs/api.md`, `apps/web/AGENTS.md`.

## Unica differenza visibile per SUB-7

Il foglio firme stampato ora ha in alto il nome della scuola e in fondo «Stampato il … alle …»
(il componente comune). Righe, colonne, testo «firmata nel registro» e colonna «Firma» (assente
con il solo registro) sono gli stessi. Gli e2e Playwright di `apps/web/e2e/admin.e2e.ts` non
guardano il foglio stampato; da riprovare a mano una stampa (anteprima di Chrome).

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Flussi ibridi: mattoni comuni, tabelle per flusso (HYB-1)

Ogni flusso della scuola è ibrido, carta e registro: la scuola sceglie per ogni passo `register`,
`paper` o `both` (`ActChannel`), e l'atto su carta si registra con autore e data, si annulla con
motivo. Invece di una tabella unica di «firme su carta» per tutti i flussi, ogni flusso ha la sua
tabella fatta allo stesso modo (`paperRecordColumns()`, `standingRecordIndex()`), perché ognuna
ha la sua chiave esterna nella stessa scuola, la sua RLS e i suoi dati in più (data del foglio,
genitore che ha firmato) e alcune contengono dati particolari (PEI, PDP). In comune sono il
dominio (`actProgress`, `checkPaperRecord`), i contratti (`PaperRecordSchema`,
`ActProgressSchema`), l'aiuto dell'API (`apps/api/src/common/paper-records.ts`) e il foglio
stampabile (`PrintSheet`). L'atto fatto nel registro vince sempre su quello di carta e resta
visibile anche se la scuola poi sceglie la sola carta. Le supplenze (SUB-7) sono passate sopra
questi mattoni senza cambiare comportamento.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — HYB-1: mattoni comuni dei flussi ibridi carta/registro: `paper-or-register.ts`
  (dominio e contratti), `paperRecordColumns()`/`standingRecordIndex()`, `apps/api/src/common/paper-records.ts`
  nell'API, `PrintSheet` A4 nella web; SUB-7 migrato sopra senza cambiare comportamento (test
  invariati, SQL di 0192 identico); regola in AGENTS.md §7. Nessuna migrazione. Test: dominio
  +7, db +1 (senza database), web +3. Aperto: HYB-2…HYB-11.
```

## Aperto, da verificare

- **Da verificare**: le schede HYB parlano di «data del foglio» e di «chi ha firmato» (genitore,
  studente maggiorenne): non sono nei mattoni comuni perché la tabella di SUB-7 non li ha e la
  scheda vieta migrazioni. Ogni scheda li aggiunge come colonne sue (`signed_on date`,
  `signed_by_guardian_id`); se l'umano li vuole comuni, un `paperSheetColumns()` in `columns.ts`.
- La scansione facoltativa resta un `ATTACHMENT_OWNER_KINDS` per flusso (come
  `substitution_sheet`): nessun aiuto comune, è già un valore aggiunto all'enum per ognuno.
- `/segreteria/parametri` non ha un blocco HYB-1: la scheda non introduce scelte nuove (la scelta
  di SUB-7 resta il blocco «Firme delle supplenze»). Le scelte delle altre schede usano
  `ActChannelSchema` e un blocco ciascuna.
- `docs/gaps.md`: la riga di HYB-1 (e delle HYB-2…HYB-11, se non ci sono ancora) va aggiunta o
  segnata fatta dall'integratore; le schede HYB-2…HYB-11 non sono in questo ramo.
- L'elenco di evacuazione (`classi/[id]/evacuazione`) non è passato su `PrintPage`: lo farà HYB-11,
  che ne cambia anche il contenuto (esito salvato).
