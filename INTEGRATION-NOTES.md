# INTEGRATION-NOTES — HYB-4 (giustificazioni: libretto di carta o registro)

Ramo card/hyb-4, costruito sopra card/hyb-1 (unito con `git merge card/hyb-1`: le note di HYB-1
sono più sotto, invariate). Scheda: `docs/tasks/HYB-4.md`.

## SQL (migrazione da generare: `pnpm --filter @registro/db db:generate --name hyb_4_paper_justifications`)

Solo colonne aggiunte e un valore aggiunto all'enum: nessuna tabella nuova, quindi nessuna RLS
nuova (`justifications` e `schools` l'hanno già). Quello che `db:generate` dovrebbe scrivere,
da confrontare:

```sql
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'justification';--> statement-breakpoint
ALTER TABLE "justifications" ADD COLUMN "channel" text DEFAULT 'register' NOT NULL;--> statement-breakpoint
ALTER TABLE "justifications" ADD COLUMN "paper_document" text;--> statement-breakpoint
ALTER TABLE "justifications" ADD COLUMN "signed_by_guardian_id" text;--> statement-breakpoint
ALTER TABLE "justifications" ADD COLUMN "signed_by_student" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "justifications" ADD COLUMN "signed_on" date;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "justification_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "justifications" ADD CONSTRAINT "justifications_signed_by_guardian_fk"
  FOREIGN KEY ("school_id","signed_by_guardian_id") REFERENCES "public"."guardianships"("school_id","id")
  ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "justifications" ADD CONSTRAINT "justifications_signer_check"
  CHECK (not ("justifications"."signed_by_student" and "justifications"."signed_by_guardian_id" is not null));
```

Migrazione a mano subito dopo (`..._hyb_4_grants.sql`, come le `_rls.sql`):

```sql
-- The school's choice is changed by the presidenza through the API.
GRANT UPDATE ("justification_channel") ON schools TO registro_app;
```

- `justifications` ha già `GRANT SELECT, INSERT` a livello di tabella (0003): valgono anche per
  le colonne nuove. **Nessun** `GRANT UPDATE` sulle colonne nuove: canale, carta, firmatario e
  data non si riscrivono; un errore si corregge annullando (colonne di annullamento, già concesse
  in 0003, con il trigger `guard_cancellation`) e scrivendo di nuovo.
- `ALTER TYPE … ADD VALUE` non può stare nella stessa transazione in cui il valore si usa: va
  bene così perché nessuno lo usa nella migrazione (come 0192 per `substitution_sheet`).
- Righe già esistenti: `channel` = `register` per tutte, anche per quelle scritte dai docenti
  (che erano in realtà di carta). Non le ho ritoccate: è un atto, non si riscrive. Vedi «Da
  verificare».
- Test da far girare con il database: `packages/db/src/paper-justifications.test.ts` (la parte
  senza database gira già), `apps/api/src/register/hyb-4.e2e.test.ts`; e quelli che ho dovuto
  aggiornare perché la risposta di `GET school/register-settings` ora ha anche `justificationChannel`:
  `apps/api/src/school-settings/criteria.e2e.test.ts`, `apps/api/src/register/reg-3.e2e.test.ts`.
  Da riprovare anche `register.e2e.test.ts`, `families.e2e.test.ts`, `office.e2e.test.ts`,
  `today.e2e.test.ts` (toccano le giustificazioni; non ho cambiato le loro attese).

## Cosa è entrato

- Dominio `packages/domain/src/justifications.ts`: `JUSTIFICATION_CHANNELS` (`register`, `paper`),
  `PAPER_JUSTIFICATION_DOCUMENTS` (`booklet`, `form`), `PAPER_JUSTIFICATION_SIGNERS`,
  `DEFAULT_JUSTIFICATION_CHANNEL` = `both`, `justificationForms(channel)`,
  `checkJustification(channel, attempt, today)` (codici `paper_justification_disabled`,
  `register_justification_disabled`, `signer_not_guardian`, `signer_not_adult`,
  `signed_on_in_future`), `justificationChannelOf`. Usa `ActChannel`, `inRegister`, `onPaper` di
  HYB-1. Nuovo valore `justification` in `ATTACHMENT_OWNER_KINDS`.
- Contratti: `PaperJustificationSchema`, `CreateJustificationSchema.paper` (facoltativo),
  `JustificationSummarySchema` e `AttendanceEvent.justification` (facoltativo, senza il motivo),
  `RegisterSettingsSchema.justificationChannel` (facoltativo nella richiesta, sempre nella
  risposta), `MyStudent.justificationChannel`.
- Drizzle: colonne in `justifications` e `schools.justification_channel` (sopra).
- API: `apps/api/src/register/justifications.ts` (controllo della scelta e del firmatario,
  riassunto, giustificazioni in piedi in una query); `createJustification` usa il canale (famiglia
  → `register`, personale → `paper`); nuovo `POST justifications/:id/cancel`; `GET me/students`
  con `justificationChannel` e `mayJustify` falso con il solo libretto; `REGISTER` in
  `criteria.ts` legge e scrive la scelta; allegato `justification` in `owner-access.ts` (docenti
  della classe e segreteria; si allega solo a una giustificazione di carta). In `audit_log` la
  riga `justification.create` ha canale, carta, firmatario e data, **mai il motivo** (può
  parlare di salute); `justification.cancel` con il motivo dell'annullamento.
- Web: blocco «Giustificazioni» in `/segreteria/parametri` (`justification-settings-block.tsx`,
  `SelectField`); `apps/web/src/components/justifications.tsx` con `PaperJustificationsDialog` (bottone
  «Libretto» per ogni studente in `classi/[id]/studenti`: registra dal libretto o dal modulo con
  chi ha firmato e la data, annulla con motivo, stampa il modulo) e `JustificationFormSheet` (il
  modulo A4 sopra `PrintPage` di HYB-1, con le assenze ancora da giustificare già scritte); in
  `famiglia/[sid]/assenze` niente «Giustifica» con il solo libretto, un avviso e «Stampa il
  modulo»; nello storico «Giustificata · Libretto, firmata da …». CSS: il foglio si stampa anche
  dentro `.family` (`globals.css`).
- Test: dominio +9 (`justifications.test.ts`), db +1 senza database (+4 con),
  web +3 (`justifications.test.tsx`), e2e API 7 casi in `hyb-4.e2e.test.ts`.
- Documenti: `docs/api.md` (rotte e codici), `docs/data-model.md` (`justifications`).

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Giustificazioni: libretto o registro, la scuola sceglie (HYB-4)

La scuola sceglie dove si giustificano le assenze (`schools.justification_channel`, un
`ActChannel` di HYB-1 nel gruppo `REGISTER`): nel registro, sul libretto (o sul modulo stampato),
o tutti e due, che è il valore iniziale perché è il comportamento di prima. Una giustificazione
scritta dalla famiglia con il suo accesso è `channel = register`; una scritta da un docente della
classe o dalla segreteria è sempre di carta (`paper`): il docente non firma per la famiglia, la
registra. Per questo una richiesta del personale senza i dati della carta (client di prima) resta
valida, di carta, con il firmatario non noto; con il solo registro è rifiutata
(`paper_justification_disabled`). Il firmatario è una tutela della stessa scuola che può
giustificare (stessa regola di `guardianMayAct`, quindi anche le scelte del maggiorenne di
FAM-1) oppure lo studente, solo se maggiorenne il giorno dell'assenza; la data scritta non può
essere dopo oggi. Le colonne nuove stanno in `justifications` e non in una tabella di carta a
parte (diversamente da SUB-7) perché qui l'atto di carta è la giustificazione stessa, non la
firma di un atto fatto altrove. Canale, carta e firmatario non si riscrivono: si annulla con
motivo (`POST justifications/:id/cancel`) e si scrive di nuovo. Il motivo resta fuori da
`audit_log`, perché può dire di salute.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — HYB-4: giustificazioni dal libretto o dal registro, la scuola sceglie
  (`justificationChannel` in `REGISTER`, blocco in `/segreteria/parametri`); il docente registra
  il libretto o il modulo con chi ha firmato e la data (`channel`, `paper_document`,
  `signed_by_guardian_id`, `signed_by_student`, `signed_on`), annulla con motivo
  (`POST justifications/:id/cancel`), allega la scansione; modulo stampabile con le assenze già
  scritte; con il solo libretto la famiglia non ha «Giustifica», con il solo registro
  `paper_justification_disabled`. Migrazione: colonne e un valore di enum. Test: dominio +9, db +1
  (+4 con database), web +3, e2e API 7. Aperto: vedi INTEGRATION-NOTES.
```

## Da verificare / aperto

- **Da verificare** (scelta della scuola o norma): una giustificazione di carta registrata dal
  docente resta «da accettare» come quelle della famiglia (in `/oggi`). Se le scuole considerano
  già accettata quella che il docente ha visto sul libretto, serve una scelta in più nel gruppo
  `REGISTER` (per esempio `paperJustificationAccepted`, iniziale falso); non l'ho aggiunta per non
  allargare la scheda.
- **Da verificare**: lo studente maggiorenne firma da sé il libretto (lo ammette il dominio, come
  per il registro). Alcuni regolamenti chiedono comunque la firma del genitore anche dopo i 18
  anni: già coperto da `adultGuardiansCanJustify` (FAM-1) per il genitore, ma non c'è una scelta
  «il maggiorenne non firma da sé». Se serve, va nel gruppo delle famiglie.
- **Da verificare**: le giustificazioni già scritte dai docenti prima di HYB-4 risultano
  `register`. Se l'umano le vuole `paper`, si può fare con una migrazione di dati riconoscibile
  (`justified_by` non è un genitore né lo studente), ma è riscrivere un atto: non l'ho fatto.
- `/oggi` (`PendingJustification`) non dice ancora se una giustificazione da accettare viene dal
  libretto: si può aggiungere `channel` facoltativo a `PendingJustificationSchema`.
- I motivi offerti (`Salute`, `Motivi di famiglia`, `Trasporti`, `Altro`) sono ancora fissi nella
  web (`REASONS` di `family.tsx`, di prima): candidati a una scelta della scuola (scheda CONF).
- Il modulo stampato riporta le date senza l'anno (usa `describeEvent`, «Lunedì 19 ottobre»);
  l'intestazione ha la data di stampa.
- Nessun e2e Playwright nuovo: da aggiungere in `apps/web/e2e/` (scelta in parametri, finestra
  «Libretto», famiglia con il solo libretto).
- `docs/gaps.md`: la riga di HYB-4 va aggiunta o segnata fatta.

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
