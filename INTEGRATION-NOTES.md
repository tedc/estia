# INTEGRATION-NOTES — HYB-5 (deleghe, permessi permanenti e uscite anticipate tra carta e registro)

Ramo card/hyb-5, costruito sopra card/hyb-1 (unito con il merge di card/hyb-1: le note di HYB-1
sono più sotto, invariate). Scheda: `docs/tasks/HYB-5.md`.

## SQL (una migrazione di schema e una di RLS, da generare e rivedere)

Lo schema Drizzle è già scritto; all'integrazione `pnpm --filter @registro/db db:generate --name
hyb_5_family_requests` deve produrre in sostanza questo (controllare nomi e ordine), poi a mano la
migrazione `hyb_5_family_requests_rls`. Tutto additivo.

```sql
-- schema (generato)
ALTER TYPE "attachment_owner_kind" ADD VALUE 'pickup_delegation';
ALTER TYPE "attachment_owner_kind" ADD VALUE 'standing_permission_request';
ALTER TYPE "attachment_owner_kind" ADD VALUE 'early_exit_request';

ALTER TABLE "schools" ADD COLUMN "pickup_delegation_channel" text DEFAULT 'both' NOT NULL;
ALTER TABLE "schools" ADD COLUMN "standing_permission_channel" text DEFAULT 'both' NOT NULL;
ALTER TABLE "schools" ADD COLUMN "early_exit_channel" text DEFAULT 'both' NOT NULL;
ALTER TABLE "schools" ADD COLUMN "early_exit_deciders" text DEFAULT 'class_teachers' NOT NULL;

ALTER TABLE "pickup_delegations" ADD COLUMN "signed_by" text;
ALTER TABLE "pickup_delegations" ADD COLUMN "signed_on" date;
ALTER TABLE "pickup_delegations" ADD CONSTRAINT "pickup_delegations_signed_by_users_id_fk"
  FOREIGN KEY ("signed_by") REFERENCES "public"."users"("id");
ALTER TABLE "pickup_delegations" ADD CONSTRAINT "pickup_delegations_paper_check"
  CHECK (("signed_by" is null) = ("signed_on" is null));

CREATE TABLE "standing_permission_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL REFERENCES "schools"("id"),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"kind" "standing_permission_kind" NOT NULL,
	"weekdays" smallint[] NOT NULL,
	"clock_time" time NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"reason" text NOT NULL,
	"requested_by" text NOT NULL REFERENCES "users"("id"),
	"recorded_by" text NOT NULL REFERENCES "users"("id"),
	"signed_on" date,
	"decision" text,
	"decided_by" text REFERENCES "users"("id"),
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"standing_permission_id" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "standing_permission_requests_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "standing_permission_requests_dates_check" CHECK ("starts_on" <= "ends_on"),
	CONSTRAINT "standing_permission_requests_weekdays_check" CHECK (cardinality("weekdays") > 0 and "weekdays" <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
	CONSTRAINT "standing_permission_requests_reason_check" CHECK (btrim("reason") <> ''),
	CONSTRAINT "standing_permission_requests_decision_check" CHECK (("decision" is null) = ("decided_by" is null) and ("decision" is null) = ("decided_at" is null)),
	CONSTRAINT "standing_permission_requests_permission_check" CHECK ("standing_permission_id" is null or "decision" = 'granted')
);
ALTER TABLE "standing_permission_requests" ADD CONSTRAINT "standing_permission_requests_student_fk"
  FOREIGN KEY ("school_id","student_id") REFERENCES "students"("school_id","id");
ALTER TABLE "standing_permission_requests" ADD CONSTRAINT "standing_permission_requests_permission_fk"
  FOREIGN KEY ("school_id","standing_permission_id") REFERENCES "standing_permissions"("school_id","id");
CREATE INDEX "standing_permission_requests_student_idx" ON "standing_permission_requests" ("student_id");

CREATE TABLE "early_exit_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL REFERENCES "schools"("id"),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"date" date NOT NULL,
	"clock_time" time NOT NULL,
	"note" text,
	"requested_by" text NOT NULL REFERENCES "users"("id"),
	"recorded_by" text NOT NULL REFERENCES "users"("id"),
	"signed_on" date,
	"decision" text,
	"decided_by" text REFERENCES "users"("id"),
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "early_exit_requests_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "early_exit_requests_decision_check" CHECK (("decision" is null) = ("decided_by" is null) and ("decision" is null) = ("decided_at" is null))
);
ALTER TABLE "early_exit_requests" ADD CONSTRAINT "early_exit_requests_student_fk"
  FOREIGN KEY ("school_id","student_id") REFERENCES "students"("school_id","id");
CREATE INDEX "early_exit_requests_student_date_idx" ON "early_exit_requests" ("student_id","date");

ALTER TABLE "attendance_events" ADD COLUMN "early_exit_request_id" text;
ALTER TABLE "attendance_events" ADD CONSTRAINT "attendance_events_exit_request_fk"
  FOREIGN KEY ("school_id","early_exit_request_id") REFERENCES "early_exit_requests"("school_id","id");
ALTER TABLE "attendance_events" ADD CONSTRAINT "attendance_events_exit_request_check"
  CHECK ("early_exit_request_id" is null or "kind" = 'early_exit');
CREATE UNIQUE INDEX "attendance_events_exit_request_idx" ON "attendance_events" ("school_id","early_exit_request_id")
  WHERE "early_exit_request_id" is not null and "cancelled_at" is null;
```

```sql
-- RLS e permessi (a mano, sul modello di 0142 e 0193)
-- Le richieste della famiglia: si scrivono una volta, si decidono una volta (il servizio aggiorna
-- solo `where decision is null`), si ritirano con motivo; mai cancellate. Le scelte della scuola
-- sono quattro colonne di schools. pickup_delegations e attendance_events hanno già INSERT su
-- tutta la tabella (0046, 0001): le colonne nuove non vogliono altri permessi.
SELECT registro_enable_tenant_rls('standing_permission_requests'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON standing_permission_requests TO registro_app;--> statement-breakpoint
GRANT UPDATE (decision, decided_by, decided_at, decision_note, standing_permission_id,
  cancelled_at, cancelled_by, cancellation_reason) ON standing_permission_requests TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON standing_permission_requests FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
SELECT registro_enable_tenant_rls('early_exit_requests'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON early_exit_requests TO registro_app;--> statement-breakpoint
GRANT UPDATE (decision, decided_by, decided_at, decision_note,
  cancelled_at, cancelled_by, cancellation_reason) ON early_exit_requests TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON early_exit_requests FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (pickup_delegation_channel, standing_permission_channel, early_exit_channel,
  early_exit_deciders) ON schools TO registro_app;
```

Facoltativo, da decidere: un trigger che rifiuti di riscrivere una decisione già presa (oggi lo
garantisce il servizio con `where decision is null`, come per altre decisioni del registro).

Test da far girare con il database: `packages/db/src/family-requests.test.ts` (RLS, permessi di
colonna, chiavi nella stessa scuola, indice unico dell'uscita), `apps/api/src/families/hyb-5.e2e.test.ts`
(giro completo), la riga nuova di `apps/api/src/school-settings/criteria.e2e.test.ts`, e per
sicurezza `apps/api/src/families/families.e2e.test.ts` e `apps/api/src/register/*.e2e.test.ts`
(`createAttendanceEvent` è toccato). `core-model.test.ts` controlla che le due tabelle nuove
abbiano la RLS.

## Cosa è entrato

- Dominio `packages/domain/src/family-requests.ts`: `FamilyActPolicy` (tre `ActChannel` di HYB-1 e
  `earlyExitDeciders`), `DEFAULT_FAMILY_ACT_POLICY` (tutto `both`, `class_teachers`),
  `checkFamilyActChannel`, `requestState`, `checkRequestDecision`, `checkFamilyRequest`,
  `mayDecideEarlyExit`, `checkEarlyExitUse`. Prefissi id `spq` e `exq`.
- Contratti `packages/contracts/src/family-requests.ts`; `PickupDelegationSchema.paper`,
  `CreateAttendanceEventSchema.earlyExitRequestId`, `AttendanceEventSchema.earlyExitRequestId`;
  tre valori nuovi di `ATTACHMENT_OWNER_KINDS`.
- API: gruppo `FAMILY_ACTS` in `criteria.ts` con `GET/POST /school/family-act-settings`; modulo
  nuovo `apps/api/src/family-requests/` (rotte in `docs/api.md`); `families.service.ts`: il
  genitore delega nel registro solo se la scuola lo usa, l'esclusione del giudice fa cadere anche
  le deleghe di carta firmate da quel genitore; `register.service.ts`: `earlyExitRequestId`
  nell'uscita (autorizzazione `guardian_request` di chi l'ha chiesta, ora presa dalla richiesta,
  la richiesta in attesa è accolta nello stesso atto); allegati in `owner-access.ts`.
- Web: blocco «Deleghe, permessi e uscite della famiglia» in `/segreteria/parametri`; moduli
  stampabili `apps/web/src/components/family-forms.tsx` (sopra `PrintPage` di HYB-1; la delega ha lo
  spazio per la copia del documento); `/famiglia/[sid]/deleghe` segue la scelta (modulo da
  stampare, deleghe di carta segnate); pagina nuova `/famiglia/[sid]/permessi` (uscita del giorno
  e permesso permanente, nel menu per genitori e studenti maggiorenni); in
  `/segreteria/studenti/[id]` la delega si registra dal modulo con il genitore firmatario, la
  data e la scansione, e un blocco nuovo registra i moduli di permesso e di uscita e fa decidere la
  presidenza; nel registro di classe un riquadro «Uscite chieste dalla famiglia» (registra
  l'uscita dalla richiesta, o la rifiuta). CSS: la stampa del foglio funziona anche dentro
  l'area famiglia (`.main > .family`).
- Test: dominio +9, web +2 (moduli), API +2 controlli di vocabolario; db e e2e scritti, saltati
  senza database.

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Deleghe, permessi e uscite della famiglia tra carta e registro (HYB-5)

Tre atti della famiglia si fanno nel registro o sul modulo di carta, come sceglie la scuola
(`/school/family-act-settings`, all'inizio tutti e due): la delega al ritiro, la richiesta di
permesso permanente e la richiesta di uscita anticipata del giorno. Il modulo di carta lo registra
la scuola con il genitore che l'ha firmato e la data scritta sopra (`signed_by`/`signed_on` della
delega, `requested_by`/`signed_on` delle richieste), l'autore resta in `audit_log`, si annulla con
motivo, la scansione è un allegato facoltativo; quella della delega, con la copia del documento,
la vedono solo la segreteria e i docenti della classe (chi controlla l'uscita). Le richieste
hanno tabelle proprie (`standing_permission_requests`, `early_exit_requests`) invece di una
tabella di «carte» di HYB-1, perché sono atti nuovi della famiglia con una decisione, non firme
di un atto della scuola. Il permesso lo decide la presidenza e, concesso, diventa un
`standing_permission` come quelli di sempre; l'uscita la decidono i docenti della classe quel
giorno e la presidenza, o solo la presidenza se la scuola lo sceglie (`early_exit_deciders`).
L'uscita registrata cita la richiesta (`attendance_events.early_exit_request_id`, una valida per
richiesta) ed è autorizzata come `guardian_request` da chi l'ha chiesta; registrarla accoglie la
richiesta che attende. Nel registro chiede chi può giustificare (genitore o studente maggiorenne).
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — HYB-5: delega al ritiro, permesso permanente e uscita anticipata del giorno nel
  registro o su carta, a scelta della scuola (`/school/family-act-settings`, blocco in
  `/segreteria/parametri`); moduli stampabili; la segreteria registra il modulo firmato con il
  genitore firmatario, la data e la scansione; la famiglia chiede permessi e uscite in
  `/famiglia/[sid]/permessi`, la presidenza o il docente decide, l'uscita cita la richiesta.
  Tabelle `standing_permission_requests`, `early_exit_requests`, colonne nuove in `schools`,
  `pickup_delegations`, `attendance_events`. Migrazione da generare. Test: dominio +9, web +2,
  db e e2e scritti (con il database). Aperto: notifiche delle richieste, delega scelta
  all'uscita dal riquadro del registro.
```

## Aperto, da verificare

- **Da verificare (legale)**: il contenuto dei moduli stampati (`family-forms.tsx`: la frase
  «sollevando la scuola da ogni responsabilità», la copia del documento fronte e retro) è un
  esempio ragionevole, non un testo approvato; molte scuole hanno il loro modulo nel regolamento
  d'istituto. Se l'umano lo vuole, il testo delle dichiarazioni diventa un parametro della scuola
  (un gruppo di `criteria.ts` con i tre testi), come il modello del verbale.
- **Da verificare (scuola)**: chi può chiedere nel registro è chi può giustificare (genitore con
  `canJustify`, studente maggiorenne). Alcune scuole vogliono che l'uscita del minorenne la chieda
  solo il genitore anche se lo studente è maggiorenne: oggi lo studente maggiorenne può chiederla.
  Se serve, un'altra scelta nel gruppo `FAMILY_ACTS`.
- L'uscita di uno studente maggiorenne chiesta da lui stesso si registra come `guardian_request`
  con `authorised_by` lo studente: il valore enumerato non ha un `student_request`. Se l'umano lo
  vuole distinto, un valore nuovo (aggiunto, non rinominato) di `ATTENDANCE_AUTHORISATIONS`.
- Le richieste non mandano ancora notifiche (alla presidenza o ai docenti quando arrivano, alla
  famiglia quando sono decise): servono valori nuovi di `NOTIFICATION_KINDS`; una scheda a parte.
- Dal riquadro «Uscite chieste dalla famiglia» l'uscita si registra senza scegliere il delegato
  che ritira; il delegato si indica dall'appello come prima (`pickupDelegationId`). Unire le due
  cose nel riquadro è un passo della webapp.
- Le e2e Playwright della webapp non coprono le schermate nuove (nessun database qui).
- Il blocco «Delega al ritiro» della segreteria ora usa sempre il modulo di carta
  (`/pickup-delegations/paper`); il vecchio `POST /students/:id/pickup-delegations` resta valido
  per l'amministrazione (compatibilità dei client) anche con la scelta «solo carta».
- `docs/gaps.md`: la riga di HYB-5 va segnata fatta dall'integratore.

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
