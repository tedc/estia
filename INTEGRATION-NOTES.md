# HYB-9: note per l'integrazione

Ramo card/hyb-9, sopra card/hyb-1 (unito con `git merge`). Nessun file in `packages/db/drizzle/`:
la migrazione va generata dall'integratore dallo schema Drizzle (`packages/db/src/schema/schools.ts`,
`packages/db/src/schema/staff-requests.ts`) e confrontata con lo SQL qui sotto.

## Migrazione (solo additiva)

Due file, come 0192/0193. Numeri da assegnare (dopo 0199 su `main`).

### `NNNN_staff_requests_on_paper.sql` (generata da drizzle-kit, attesa così)

```sql
ALTER TABLE "schools" ADD COLUMN "staff_request_submission" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_request_decision" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD COLUMN "channel" text DEFAULT 'register' NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD COLUMN "submitted_on" date;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD COLUMN "recorded_by" text;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD COLUMN "decision_channel" text;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD COLUMN "decided_on" date;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD COLUMN "decision_recorded_by" text;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_decision_recorded_by_users_id_fk" FOREIGN KEY ("decision_recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_channel_check" CHECK (("staff_requests"."channel" = 'register' and "staff_requests"."submitted_on" is null and "staff_requests"."recorded_by" is null)
        or ("staff_requests"."channel" = 'paper' and "staff_requests"."submitted_on" is not null and "staff_requests"."recorded_by" is not null));--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_decision_channel_check" CHECK (("staff_requests"."decision_channel" is null and "staff_requests"."decided_on" is null and "staff_requests"."decision_recorded_by" is null)
        or ("staff_requests"."decision_channel" = 'register' and "staff_requests"."status" in ('approved', 'rejected') and "staff_requests"."decided_on" is null and "staff_requests"."decision_recorded_by" is null)
        or ("staff_requests"."decision_channel" = 'paper' and "staff_requests"."status" in ('approved', 'rejected') and "staff_requests"."decided_on" is not null and "staff_requests"."decision_recorded_by" is not null));
```

Le righe esistenti passano i due vincoli: `channel` prende `register` e le altre colonne restano
null (le domande decise prima dell'8/11 hanno `decision_channel` null, ammesso).

### `NNNN_staff_requests_on_paper_rls.sql` (scritta a mano)

```sql
-- Requests of the personnel between paper and register (HYB-9, NNNN): no new table, so no new
-- RLS (staff_requests has it since 0083). The insert grant on the table covers the new columns;
-- the decision writes three more, and the school's choice is two columns of schools.
GRANT UPDATE (decision_channel, decided_on, decision_recorded_by) ON staff_requests TO registro_app;--> statement-breakpoint
GRANT UPDATE (staff_request_submission, staff_request_decision) ON schools TO registro_app;
```

`registro_enable_tenant_rls` non serve: nessuna tabella nuova. Il trigger
`registro_guard_staff_request` (0083) continua a rifiutare ogni modifica dopo la decisione o
l'annullamento, quindi anche l'annullamento della segreteria vale solo in attesa.

## Test da lanciare con il database

- `apps/api/src/staff-requests/hyb-9.e2e.test.ts` (nuovo): modulo registrato dalla segreteria con la
  data di consegna, protocollato, nel saldo, visto dal richiedente, scansione allegata, deciso nel
  registro; decisione su carta con il decisore e la data (`not_the_decider`,
  `decided_before_submission`, `already_decided`); annullamento della segreteria; rifiuti
  `paper_not_used` / `register_not_used` secondo la scelta della scuola.
- Restano da far girare verdi: `staff-requests.e2e.test.ts`, `pers-1`, `pers-2` (la segreteria
  continua a non leggere gli allegati delle domande presentate nel registro), `pers-5`, `conf-1`,
  `concurrency.e2e.test.ts`, `attachments.e2e.test.ts`, `packages/db/src/rls.test.ts`.
- Senza database: `packages/db/src/staff-request-channels.test.ts` controlla colonne e vincoli dello
  schema; `packages/domain/src/staff-request-channels.test.ts`; `apps/web/src/components/staff-request-form.test.tsx`.

## Voce per `docs/decisions.md`

```markdown
### 2026-11-08 — Domande del personale su carta (HYB-9)

Ferie, permessi, congedi, malattia e sciopero si presentano nel registro da chi li chiede oppure
sul modulo di carta consegnato in segreteria, che la segreteria registra per conto della persona
con la data di consegna (`staff_requests.channel = 'paper'`, `submitted_on`, `recorded_by`): è
quella data, non il giorno della registrazione, che conta per il preavviso del CCNL. La domanda di
carta è protocollata, notificata e decisa come le altre; il richiedente la vede fra le sue. La
decisione si dà nel registro come prima oppure si registra «decisa su carta» con chi ha firmato
(`decided_by`, che quel giorno doveva averne il potere: la scelta della scuola o una delega in
vigore) e la data scritta sul modulo (`decided_on`), registrata da `decision_recorded_by`. La scuola
sceglie dove si presentano e dove si decidono (`schools.staff_request_submission`,
`schools.staff_request_decision`: registro, carta o entrambi; iniziale entrambi) nel gruppo
`STAFF_LEAVE` (`/school/staff-leave-settings`), con un blocco in `/segreteria/parametri`. Nessuna
tabella nuova: la domanda di carta è la domanda stessa, non una registrazione accanto all'atto
come le firme delle supplenze; dai mattoni di HYB-1 si riusano `ActChannel`, `actChannelOf`,
`checkPaperRecord` e `PrintSheet` (modulo stampabile per tipo con il saldo residuo). La segreteria
annulla con motivo una domanda di carta solo finché attende la decisione, come il ritiro del
richiedente; la scansione è un allegato `staff_request` che la segreteria mette e legge solo sulle
domande di carta.
```

## Riga per `docs/devlog.md`

```markdown
- 2026-11-08 — HYB-9: domande del personale su carta. `POST staff-requests/paper` (la segreteria
  registra il modulo per la persona con la data di consegna), `GET staff-requests/paper`,
  `POST staff-requests/:id/paper-decision` (decisa su carta con decisore e data), `cancel-paper`;
  scelta della scuola `submissionChannel`/`decisionChannel` in `staff-leave-settings` (iniziale
  entrambi) con blocco in `/segreteria/parametri`; modulo stampabile per tipo con il saldo in
  `/personale` e `/segreteria/personale`; dominio `staff-request-channels.ts` (6 test), schema
  (2 test), web (3 test), e2e `hyb-9.e2e.test.ts` (5 casi, da far girare con il database).
  Migrazione additiva da generare: 6 colonne di `staff_requests`, 2 di `schools`, grant.
```

## `docs/gaps.md`

Segnare HYB-9 come fatta (scheda `docs/tasks/HYB-9.md` già aggiornata).

## Da verificare / aperto

- **Da verificare**: se la decisione «su carta» debba avere un proprio numero di protocollo in uscita
  (oggi sì, come quella nel registro, registrato dalla segreteria al momento della registrazione) o
  il numero già scritto a mano sul modulo. Se la scuola protocolla a mano, servirà un campo per il
  numero esistente (stesso problema di `principal_delegations.protocol_signature`).
- **Da verificare**: la data di consegna nel passato non ha un limite (solo «non dopo oggi»). Se la
  scuola vuole un limite (per esempio entro l'anno scolastico o N giorni), è un parametro nuovo del
  gruppo `STAFF_LEAVE`.
- **Aperto**: una malattia o uno sciopero registrati da carta per errore (stato `recorded`) non si
  annullano: il trigger 0083 e il vincolo `staff_requests_withdrawal_check` lo vietano dopo la
  registrazione. Oggi si annulla l'assenza del personale nella sua schermata; un annullamento della
  domanda registrata richiede di allargare il vincolo (non additivo) e va deciso dall'umano.
- **Aperto**: il modulo stampabile del docente si stampa con i dati del form ancora da inviare; non
  c'è (ancora) la stampa di una domanda già presentata con il suo protocollo (utile per la firma su
  carta di una domanda nata nel registro). Piccola scheda facile.
- **Aperto**: la decisione su carta si registra dalla lista delle domande di carta; l'API la accetta
  anche per una domanda nata nel registro (`POST staff-requests/:id/paper-decision`), ma la webapp
  non la offre ancora lì.
- Sovrapposizioni: PERS-12 (decreti di assenza) potrà usare `decision_channel` e `decided_on`.

---

Note di HYB-1, arrivate con il merge di card/hyb-1 (restano valide):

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
