# INTEGRATION-NOTES — HYB-2 (moduli e uscite tra carta e registro)

Ramo card/hyb-2, sopra card/hyb-1 (unito all'inizio: le note di HYB-1 sono in fondo a questo file,
invariate). Scheda: `docs/tasks/HYB-2.md`.

## SQL (migrazione da generare: nessun file in `packages/db/drizzle/` in questo ramo)

Schema Drizzle cambiato in `packages/db/src/schema/{schools,consents,trips}.ts` e il valore
`consent_paper_answer` di `ATTACHMENT_OWNER_KINDS` (`packages/domain/src/vocabulary.ts`, enum
`attachment_owner_kind`). All'integrazione: `pnpm --filter @registro/db db:generate --name hyb_2`
deve produrre questo (rivedere, poi la seconda migrazione `hyb_2_rls` a mano):

```sql
-- 0200_hyb_2.sql (schema)
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'consent_paper_answer';--> statement-breakpoint
CREATE TABLE "consent_paper_answers" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"response_id" text NOT NULL,
	"request_id" text NOT NULL,
	"signed_on" date NOT NULL,
	"signer" text NOT NULL,
	"guardian_id" text,
	"second_guardian_id" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "consent_paper_answers_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "consent_paper_answers_signer_check" CHECK (("consent_paper_answers"."signer" = 'self' and "consent_paper_answers"."guardian_id" is null and "consent_paper_answers"."second_guardian_id" is null) or ("consent_paper_answers"."signer" = 'guardian' and "consent_paper_answers"."guardian_id" is not null and "consent_paper_answers"."second_guardian_id" is distinct from "consent_paper_answers"."guardian_id"))
);
--> statement-breakpoint
CREATE TABLE "trip_companion_commitments" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"companion_id" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "trip_companion_commitments_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "trip_companion_paper_commitments" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"companion_id" text NOT NULL,
	"signed_on" date NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "trip_companion_paper_commitments_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "consent_answer_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "trip_companion_commitment" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "trip_approval_needs_commitment" boolean DEFAULT true NOT NULL;--> statement-breakpoint
-- The paper answer is a new respondent role (a value added, never renamed): the check widens.
ALTER TABLE "consent_responses" DROP CONSTRAINT "consent_responses_role_check";--> statement-breakpoint
ALTER TABLE "consent_responses" ADD CONSTRAINT "consent_responses_role_check" CHECK ("consent_responses"."respondent_role" in ('guardian', 'self', 'paper'));--> statement-breakpoint
ALTER TABLE "consent_paper_answers" ADD CONSTRAINT "consent_paper_answers_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_paper_answers" ADD CONSTRAINT "consent_paper_answers_guardian_id_users_id_fk" FOREIGN KEY ("guardian_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_paper_answers" ADD CONSTRAINT "consent_paper_answers_second_guardian_id_users_id_fk" FOREIGN KEY ("second_guardian_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_paper_answers" ADD CONSTRAINT "consent_paper_answers_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_paper_answers" ADD CONSTRAINT "consent_paper_answers_response_fk" FOREIGN KEY ("school_id","response_id") REFERENCES "public"."consent_responses"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_paper_answers" ADD CONSTRAINT "consent_paper_answers_request_fk" FOREIGN KEY ("school_id","request_id") REFERENCES "public"."consent_requests"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_companion_commitments" ADD CONSTRAINT "trip_companion_commitments_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_companion_commitments" ADD CONSTRAINT "trip_companion_commitments_companion_fk" FOREIGN KEY ("school_id","companion_id") REFERENCES "public"."trip_companions"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_companion_paper_commitments" ADD CONSTRAINT "trip_companion_paper_commitments_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_companion_paper_commitments" ADD CONSTRAINT "trip_companion_paper_commitments_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_companion_paper_commitments" ADD CONSTRAINT "trip_companion_paper_commitments_companion_fk" FOREIGN KEY ("school_id","companion_id") REFERENCES "public"."trip_companions"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "consent_paper_answers_standing_unique" ON "consent_paper_answers" USING btree ("school_id","response_id") WHERE "consent_paper_answers"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "consent_paper_answers_request_idx" ON "consent_paper_answers" USING btree ("request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "trip_companion_commitments_standing_unique" ON "trip_companion_commitments" USING btree ("school_id","companion_id") WHERE "trip_companion_commitments"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "trip_companion_paper_commitments_standing_unique" ON "trip_companion_paper_commitments" USING btree ("school_id","companion_id") WHERE "trip_companion_paper_commitments"."cancelled_at" is null;
```

`ALTER TYPE … ADD VALUE` non si usa nella stessa transazione in cui nasce: nessun dato lo usa qui,
come in 0192. Il cambio del CHECK di `consent_responses` allarga soltanto i valori ammessi (le righe
esistenti restano valide): se drizzle-kit lo genera come DROP/ADD va bene così.

```sql
-- 0201_hyb_2_rls.sql (RLS, permessi, guardie): modello 0142 e 0193
SELECT registro_enable_tenant_rls('consent_paper_answers'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON consent_paper_answers TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON consent_paper_answers TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON consent_paper_answers FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
SELECT registro_enable_tenant_rls('trip_companion_commitments'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON trip_companion_commitments TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON trip_companion_commitments TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON trip_companion_commitments FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
SELECT registro_enable_tenant_rls('trip_companion_paper_commitments'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON trip_companion_paper_commitments TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON trip_companion_paper_commitments TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON trip_companion_paper_commitments FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (consent_answer_channel, trip_companion_commitment, trip_approval_needs_commitment) ON schools TO registro_app;
```

I numeri 0200/0201 sono indicativi: altri rami (PLAN-5, DEL-2, REG-8, PERS-12, PROT-5, HYB-*)
generano migrazioni; una per volta, rigenerando sopra l'ultima unita.

Test da far girare con il database (saltati qui): `packages/db/src/hybrid-consents.test.ts` (RLS,
solo annullamento, chiavi nella stessa scuola, CHECK di chi firma, scelte della scuola),
`apps/api/src/consents/hyb-2.e2e.test.ts` (tagliando registrato, annullato con motivo e audit,
conteggio dei partecipanti autorizzati, scelte registro/carta, due firme, impegno degli
accompagnatori prima dell'approvazione, `trip-settings`), `apps/api/src/school-settings/criteria.e2e.test.ts`
(gruppo nuovo `consent-channel-settings`), e i due e2e delle uscite aggiornati
(`trips.e2e.test.ts`, `disability-companion.e2e.test.ts`: ora l'accompagnatore prende l'impegno
prima dell'approvazione). Web: `apps/web/e2e/admin.e2e.ts` (uscita: la presidenza registra il
foglio firmato dell'accompagnatore prima di «Approva»).

## Cosa è entrato

- Dominio `packages/domain/src/hybrid-consents.ts` sopra HYB-1: `DEFAULT_CONSENT_ANSWER_CHANNEL`,
  `answersInRegister`, `requiredGuardianSignatures`, `checkPaperConsent` (= `checkPaperRecord` con i
  motivi del modulo: date del foglio, chi firma, due firme), `commitmentProgress` (= `actProgress`),
  `committedCompanions`, `checkRegisterCommitment`, `checkPaperCommitment`,
  `DEFAULT_COMPANION_COMMITMENT_POLICY`; `checkTripApproval` accetta `committed` e risponde
  `companion_commitment_missing`. Prefissi nuovi `cpa`, `tcc`, `tcp`.
- Contratti: `CONSENT_RESPONDENT_ROLES` (`paper` aggiunto), `RecordPaperConsentSchema`,
  `ConsentPaperAnswerSchema`, `ConsentPaperSignersSchema`, `paperAnswer`/`answerChannel` nello stato,
  `respondentRole`/`answerOnPaper` in `/me/consent-requests`; `ConsentChannelSettingsSchema`;
  `TripSettingsSchema` con `companionCommitment` e `approvalNeedsCommitment` (facoltativi);
  in `FieldTripSchema` `commitment`/`paperCommitment` per accompagnatore, `committedCompanions`,
  `commitment`, `classGroupId` del partecipante; `RecordPaperCommitmentSchema`.
- API: gruppo `CONSENT_CHANNELS` e `TRIPS` allargato in `criteria.ts`, rotte
  `GET`/`POST /school/consent-channel-settings`; modulo nuovo `consents/consent-paper.*` (firmatari, tagliando,
  annullamento) che usa `standingPaperRecord`/`requirePaperRecord`/`cancelStandingPaperRecord` di HYB-1;
  `trips/trip-commitments.*` e `apps/api/src/trips/commitment-traces.ts`; `consents.service.ts` rifiuta la
  risposta nel registro con la sola carta (`register_not_used`) e la revoca annulla anche il
  tagliando; allegati `consent_paper_answer` solo per l'amministrazione.
- Web: blocco «Risposte ai moduli» e, nel dettaglio di un modulo, «Stampa i tagliandi»,
  «Registra il tagliando» (chi ha firmato, data del foglio, seconda firma), «Annulla», «Scansione»
  (`/segreteria/moduli`, componenti `consent-slips.tsx`, `paper-answer-dialog.tsx`,
  `consent-channel-block.tsx`); in `/uscite` stato dell'obbligo di vigilanza per accompagnatore,
  «Assumo l'obbligo di vigilanza», «Foglio firmato», «Elenco per l'agenzia» (`trip-list-sheet.tsx`)
  e il blocco «Obbligo di vigilanza degli accompagnatori» per la presidenza; in `/famiglia/[sid]`
  il modulo con la sola carta si mostra senza pulsanti e la risposta su carta dice «Sul tagliando».
  `PrintPage` ha un `intro` facoltativo (testo sopra la tabella), CSS `.print-cut`, `.print-sign`.

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Moduli e uscite tra carta e registro (HYB-2)

Un modulo (anche l'autorizzazione di un'uscita) si risponde nel registro o sul tagliando stampato,
come sceglie la scuola (`schools.consent_answer_channel`: `register`, `paper`, `both`, all'inizio
`both`). Il tagliando firmato lo registra la segreteria: diventa una risposta in `consent_responses`
con `respondent_role = 'paper'` (valore aggiunto, `responded_by` = chi l'ha registrato), e i dati
del foglio (data scritta, genitori che hanno firmato o studente maggiorenne) stanno in
`consent_paper_answers`, un registro di carta di HYB-1. Così la risposta su carta vale come quella
nel registro dappertutto (conteggi, partecipanti autorizzati, pagamenti) senza toccare chi legge le
risposte. Il foglio si giudica dalla data scritta: firmato fra la pubblicazione e la scadenza, si
può registrare anche dopo. Con `all_guardians` accettare vuole la firma di ogni genitore che può
agire, al massimo le due righe del tagliando; rifiutare basta uno, come nel registro. Annullare il
tagliando annulla anche la risposta; la revoca della famiglia dal registro annulla anche il
tagliando. Gli accompagnatori assumono l'obbligo di vigilanza (C.M. 291/1992) con un tocco nel
registro (`trip_companion_commitments`) o sul foglio registrato dalla segreteria
(`trip_companion_paper_commitments`); la scuola sceglie dove (`trip_companion_commitment`) e se la
presidenza approva solo quando gli accompagnatori richiesti l'hanno assunto
(`trip_approval_needs_commitment`, all'inizio sì: lo chiede la scheda). Dopo l'approvazione
l'impegno non si ritira né si annulla.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — HYB-2: moduli e uscite tra carta e registro: la scuola sceglie dove si risponde ai
  moduli (`consent-channel-settings`), la segreteria stampa i tagliandi e registra quelli firmati
  (`consent_paper_answers`, `respondent_role` `paper`, annullabili, scansione) che contano per i
  partecipanti autorizzati; obbligo di vigilanza degli accompagnatori nel registro o sul foglio,
  atteso dall'approvazione (`trip-settings`); elenco stampabile per l'agenzia. Migrazione da
  generare (schema + RLS). Test: dominio +11, web +4, db 5 e api e2e 8 (con il database).
  Aperto: scansione del foglio degli accompagnatori, firmatari non registrati come utenti.
```

## Aperto, da verificare

- **Da verificare** (scelta della scuola, valore iniziale come dice la scheda): l'approvazione
  aspetta l'impegno degli accompagnatori (`trip_approval_needs_commitment = true`). Prima di HYB-2
  non lo aspettava: le uscite proposte prima della migrazione e non ancora approvate ora chiedono
  l'impegno. Se l'umano preferisce non cambiare il comportamento di chi c'è già, la migrazione può
  mettere `DEFAULT true` ma `UPDATE schools SET trip_approval_needs_commitment = false` per le scuole
  esistenti (non fatto qui).
- **Da verificare**: con `all_guardians` e tre o più genitori che possono agire il tagliando ne
  chiede due (le righe del foglio), mentre nel registro rispondono tutti (`jointConsentAnswer`).
  È una scelta mia, nel dominio (`requiredGuardianSignatures`): se serve diversa, diventa un
  parametro della scuola.
- **Da verificare**: chi firma il tagliando deve essere un utente del registro con una tutela
  (`guardianships`): un genitore senza account non si può indicare. La segreteria lo aggiunge in
  anagrafica, oppure serve un campo «firmato da» libero (non fatto: la scheda chiede «quale
  genitore»).
- La scansione è solo per il tagliando dei moduli (`consent_paper_answer`); per il foglio degli
  accompagnatori non c'è un allegato (la scheda lo chiede solo per i moduli): un valore in più
  dell'enum se serve.
- `todayInItaly(form.createdAt)` dà la data di pubblicazione per il controllo «firmato prima del
  modulo»; i moduli nuovi di una versione successiva partono dalla loro data.
- `docs/gaps.md`: la riga di HYB-2 va segnata fatta dall'integratore. `docs/decisions.md`,
  `docs/devlog.md`, `memory/current-task.md` non toccati.
- La webapp non è stata provata nel browser (nessun database qui): da provare a mano la stampa dei
  tagliandi (anteprima di Chrome, una pagina A4 per studente) e l'elenco per l'agenzia.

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
