# INTEGRATION-NOTES — HYB-6 (PEI, PDP e PFI firmati su carta)

Ramo card/hyb-6, costruito sopra card/hyb-1 (unito con `git merge card/hyb-1`: le note di HYB-1
restano più sotto). Scheda: `docs/tasks/HYB-6.md`.

**Serve una migrazione** (due file, numeri dopo l'ultima unita in main; qui l'ultima è 0199). Lo
schema Drizzle è già aggiornato (`packages/db/src/schema/student-plans.ts`, `schools.ts`): generare
la prima con `drizzle-kit generate` e confrontarla con lo SQL qui sotto, scrivere la seconda a mano.

## SQL

### 1. Schema (`02xx_plan_paper_signatures.sql`)

```sql
CREATE TABLE "student_plan_paper_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"plan_id" text NOT NULL,
	"signer_role" text NOT NULL,
	"signer_user_id" text,
	"kind" "plan_signature_kind" NOT NULL,
	"signed_on" date NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "student_plan_paper_signatures_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "student_plan_paper_signatures_signer_check" CHECK (("student_plan_paper_signatures"."signer_role" = 'guardian' and "student_plan_paper_signatures"."signer_user_id" is not null) or ("student_plan_paper_signatures"."signer_role" = 'student' and "student_plan_paper_signatures"."signer_user_id" is null))
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "plan_signature_pei" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "plan_signature_pdp" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "plan_signature_pfi" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "plan_signature_quorum" text DEFAULT 'any' NOT NULL;--> statement-breakpoint
ALTER TABLE "student_plan_signatures" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "student_plan_signatures" ADD COLUMN "cancelled_by" text;--> statement-breakpoint
ALTER TABLE "student_plan_signatures" ADD COLUMN "cancellation_reason" text;--> statement-breakpoint
ALTER TABLE "student_plan_paper_signatures" ADD CONSTRAINT "student_plan_paper_signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_plan_paper_signatures" ADD CONSTRAINT "student_plan_paper_signatures_signer_user_id_users_id_fk" FOREIGN KEY ("signer_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_plan_paper_signatures" ADD CONSTRAINT "student_plan_paper_signatures_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_plan_paper_signatures" ADD CONSTRAINT "student_plan_paper_signatures_plan_fk" FOREIGN KEY ("school_id","plan_id") REFERENCES "public"."student_plans"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "student_plan_paper_signatures_standing_unique" ON "student_plan_paper_signatures" USING btree ("school_id","plan_id","signer_role",coalesce("signer_user_id", '')) WHERE "student_plan_paper_signatures"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "student_plan_paper_signatures_plan_idx" ON "student_plan_paper_signatures" USING btree ("plan_id");--> statement-breakpoint
-- The register signature becomes cancellable: one STANDING signature per person and version
-- (the old constraint allowed one ever, so a mistaken signature could never be given again).
-- Looser than before, no row changes: every existing row is standing and was already unique.
ALTER TABLE "student_plan_signatures" DROP CONSTRAINT "student_plan_signatures_unique";--> statement-breakpoint
CREATE UNIQUE INDEX "student_plan_signatures_standing_unique" ON "student_plan_signatures" USING btree ("plan_id","user_id") WHERE "student_plan_signatures"."cancelled_at" is null;
```

Nota: è l'unico passo non puramente additivo (si toglie un vincolo per metterne uno più largo,
come 0004 per un check). Se l'integratore preferisce non toglierlo, va tolto anche il test
«Cancelled, the person may sign again» in `packages/db/src/plan-cycle.test.ts` e il caso «then the
guardian signs again» in `apps/api/src/student-plans/hyb-6.e2e.test.ts`: la firma annullata nel
registro si potrebbe allora rifare solo su carta.

### 2. RLS e permessi (`02xx_plan_paper_signatures_rls.sql`, modello 0193 e 0142)

```sql
-- RLS, grants and guards for PEI, PDP and PFI signed on paper (HYB-6): a paper record is written
-- once and only cancelled, with a reason; a signature in the register is cancelled the same way,
-- never deleted. The school's choice is four columns of schools.
SELECT registro_enable_tenant_rls('student_plan_paper_signatures'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON student_plan_paper_signatures TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON student_plan_paper_signatures TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON student_plan_paper_signatures FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON student_plan_signatures TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON student_plan_signatures FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (plan_signature_pei, plan_signature_pdp, plan_signature_pfi, plan_signature_quorum) ON schools TO registro_app;
```

`student_plan_signatures` ha già RLS e `GRANT SELECT, INSERT` (0075): nessun DELETE, nessun altro
UPDATE. Verificare che una tabella non abbia già un trigger `guard_cancellation` (no: 0075 non lo
crea per `student_plan_signatures`).

Test da far girare con il database di test: `packages/db/src/plan-paper-signatures.test.ts`,
`packages/db/src/plan-cycle.test.ts` (aggiornato: indice `…_standing_unique`, annullamento),
`apps/api/src/student-plans/hyb-6.e2e.test.ts`, e gli e2e esistenti del piano
(`plan-cycle.e2e.test.ts`, `special-data.e2e.test.ts`) e della webapp (`apps/web/e2e/admin.e2e.ts`,
aggiornato: dopo «Firmo» la riga del firmatario dice «firmato nel registro il …»).

## Cosa è entrato

- Dominio `packages/domain/src/plan-signatures.ts`: `PlanSignaturePolicy` (`pei`, `pdp`, `pfi`:
  `ActChannel` di HYB-1; `quorum`: `any`|`all`), `DEFAULT_PLAN_SIGNATURE_POLICY` (tutti `both`,
  `any`: come prima), `planSignaturePolicyOf`, `expectedPlanSigners` (i genitori; lo studente per
  il PFI), `planSignatureStatus` (per firmatario con `actProgress`, chi ha firmato e non è più
  genitore resta elencato, non atteso), `checkPlanRegisterSignature`, `checkPlanPaperSignature`
  (sopra `checkPaperRecord`); prefisso id `planPaperSignature: 'pps'`.
- Contratti: `PlanSignatureSettingsSchema`, `RecordPlanPaperSignatureSchema`,
  `PlanSignatureStatusSchema`/`PlanSignerSchema`/`PlanPaperSignatureSchema`; `signatureStatus` in
  ogni versione (null se non approvata), `id` in `signatures`, `signed` in `plan-measures`.
- API: gruppo `PLAN_SIGNATURES` in `criteria.ts` con `GET/POST school/plan-signature-settings`;
  `PlanSignaturesService`/`Controller` (`POST student-plans/:id/paper-signatures`,
  `POST student-plan-paper-signatures/:id/cancel`, `POST student-plan-signatures/:id/cancel`), solo
  chi ha `students.special`; `sign` rifiuta `register_not_used` e conta anche la firma su carta;
  azioni in `audit_log`: `student_plan.paper_sign`, `student_plan.paper_sign_cancel`,
  `student_plan.sign_cancel`, `school.plan_signature_settings`. Le letture restano auditate come
  prima (`student_plan.read`, `student_plan.list`, `student_plan.measures_read`); la scansione è un
  allegato `student_plan` (già auditato al download, nessuna modifica a `owner-access.ts`).
- Web: blocco «Firme di PEI, PDP e PFI» in `/segreteria/parametri`; in `PlanView` il blocco
  «Firme» (per firmatario: firmato nel registro, su carta, non ancora; «Firmato su carta» e
  «Annulla la firma» per chi tiene i dati particolari), «Stampa per la firma» con `PrintSheet`
  (versione approvata, sezioni, misure, spazio firme solo se la scuola usa la carta); tag
  «firmato»/«da firmare» nel riepilogo della scheda studente; `apps/web/src/components/plan-signers.ts` con
  test.

## Voce per `docs/decisions.md`

### 2026-11-08 — PEI, PDP e PFI firmati nel registro o su carta (HYB-6)

La famiglia prende visione o firma una versione approvata nel registro, con il proprio account, o
sulla versione stampata (al tavolo del GLO, in segreteria). La scuola sceglie per ciascun piano
(PEI, PDP, PFI) se usa il registro, la carta o tutti e due (all'inizio tutti e due, come prima), e
quando una versione è «firmata»: basta una firma (all'inizio) o servono tutte quelle dei genitori
che possono agire per lo studente (e dello studente per il PFI). La firma su carta la registra chi
tiene i dati particolari (`students.special`), con la data scritta sul foglio, in una tabella
propria (`student_plan_paper_signatures`, mattoni di HYB-1); la firma nel registro diventa
annullabile con motivo e non si cancella mai; per permettere di rifirmare dopo un annullamento il
vincolo «una firma per persona e versione» diventa «una firma valida». La scansione del foglio è
un allegato facoltativo del piano. Lo studente firma su carta senza bisogno di un account (il
firmatario è il ruolo, non un utente).

## Riga per `docs/devlog.md`

`2026-11-08` HYB-6: PEI, PDP e PFI firmati nel registro o su carta, a scelta della scuola per
ciascun piano (`GET/POST school/plan-signature-settings`, blocco in `/segreteria/parametri`, anche «una
firma basta» o «tutte»); `student_plan_paper_signatures` con data del foglio, annullabile; firma
nel registro annullabile; stato per firmatario nella scheda del piano, stampa della versione
approvata, «firmato» nel riepilogo. Dominio 8 test nuovi, web 3, db 4 + 1 aggiornato, e2e API 7
(saltati senza database). Migrazione da generare (SQL in INTEGRATION-NOTES). Aperto: firme dello
studente maggiorenne e del GLO sul foglio (PLAN-5).

## Aperto, da verificare

- **Da verificare**: quando un PEI/PDP è «firmato» (una firma di un genitore o di entrambi i
  genitori). Messo come parametro della scuola (`quorum`, all'inizio `any`); serve il parere della
  scuola o di chi segue la normativa (responsabilità genitoriale condivisa, art. 316 e 337-ter
  c.c.; per il PEI D.I. 182/2020).
- **Da verificare**: se lo studente maggiorenne debba firmare PEI e PDP al posto o accanto ai
  genitori: è PLAN-5 (non in questo ramo, il suo e2e è ancora `describe.skip`). Oggi lo studente
  firma solo il proprio PFI; chi prende PLAN-5 aggiunge il ruolo a `expectedPlanSigners` (i ruoli
  si aggiungono, `PLAN_SIGNER_ROLES`) e i componenti del GLO alla stampa.
- I genitori attesi sono quelli che `guardianMayAct(…, 'record', …)` ammette oggi (esclusi dal
  tribunale fuori; maggiorenni come decide la scuola, FAM-1). Chi ha firmato e non è più genitore
  resta elencato, non atteso.
- La firma su carta si registra solo con la data del foglio non futura e non prima della data
  di approvazione (la stessa data va bene: firmato al tavolo del GLO).
- La stampa usa `PrintSheet` di HYB-1: nessuna regola CSS nuova.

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
