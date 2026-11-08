# Note di integrazione: SUB-7 (supplenze ibride, registro e foglio firme)

Branch card/sub-7. Nessun database toccato: lo schema Drizzle è cambiato, la migrazione va
generata dall'integratore (`pnpm --filter @registro/db db:generate`, poi rivista) e completata con
l'SQL di RLS e permessi qui sotto. La scheda `docs/tasks/SUB-7.md` è nuova: aggiungila all'indice
di `docs/gaps.md` (Personale › Supplenze, livello difficile) e segnala come fatta.

## 1. Migrazione dello schema (da generare: 0182)

Ciò che `db:generate` deve produrre, da verificare nel SQL:

```sql
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'substitution_sheet';

ALTER TABLE "schools" ADD COLUMN "substitution_acknowledgement" text DEFAULT 'both' NOT NULL;
ALTER TABLE "schools" ADD COLUMN "substitution_lesson_signature" text DEFAULT 'both' NOT NULL;

CREATE TABLE "substitution_paper_signatures" (
  "id" text PRIMARY KEY NOT NULL,
  "school_id" text NOT NULL REFERENCES "schools"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "substitution_id" text NOT NULL,
  "recorded_by" text NOT NULL REFERENCES "users"("id"),
  "cancelled_at" timestamp with time zone,
  "cancelled_by" text,
  "cancellation_reason" text,
  CONSTRAINT "substitution_paper_signatures_school_id_id_unique" UNIQUE ("school_id", "id"),
  CONSTRAINT "substitution_paper_signatures_substitution_fk"
    FOREIGN KEY ("school_id", "substitution_id") REFERENCES "substitutions"("school_id", "id")
);
CREATE UNIQUE INDEX "substitution_paper_signatures_standing_unique"
  ON "substitution_paper_signatures" ("school_id", "substitution_id") WHERE "cancelled_at" is null;

CREATE TABLE "substitution_sheets" (
  "id" text PRIMARY KEY NOT NULL,
  "school_id" text NOT NULL REFERENCES "schools"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "date" date NOT NULL,
  "created_by" text NOT NULL REFERENCES "users"("id"),
  CONSTRAINT "substitution_sheets_school_id_id_unique" UNIQUE ("school_id", "id")
);
CREATE UNIQUE INDEX "substitution_sheets_day_unique" ON "substitution_sheets" ("school_id", "date");
```

`ALTER TYPE … ADD VALUE` come in `0179_staff_request_attachments.sql`: se drizzle-kit lo mette
nella stessa migrazione delle tabelle va bene (il valore nuovo non viene usato nella stessa
transazione).

## 2. Migrazione di RLS e permessi (a mano: 0183_substitution_signatures_rls.sql)

```sql
-- RLS, grants and guards for substitutions between paper and register (SUB-7, 0182): a paper
-- mark is written once and only cancelled, with a reason; the day's sheet is written once and
-- never changed (its scanned paper is an attachment). The school's choice is two columns of schools.
SELECT registro_enable_tenant_rls('substitution_paper_signatures'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON substitution_paper_signatures TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON substitution_paper_signatures TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON substitution_paper_signatures FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
SELECT registro_enable_tenant_rls('substitution_sheets'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON substitution_sheets TO registro_app;--> statement-breakpoint
GRANT UPDATE (substitution_acknowledgement, substitution_lesson_signature) ON schools TO registro_app;
```

Niente `DELETE`, niente altro `UPDATE`: lo verificano `packages/db/src/substitution-signatures.test.ts`
(un solo segno valido per supplenza, annullato e mai cancellato, chiave della stessa scuola, un
foglio per scuola e giorno) e `core-model.test.ts` (RLS su ogni tabella).

## 3. Test da far girare con il database

- `packages/db/src/substitution-signatures.test.ts` (nuovo).
- `apps/api/src/substitutions/sub-7.e2e.test.ts` (nuovo): avviso, presa visione nel registro,
  «firmato sul foglio» (403 per il docente, 422 `already_marked`, la supplenza segnata non si
  annulla, annullamento con motivo e `audit_log`), firma dell'ora nel registro, solo registro
  (`sheetSignatures: false`, 422 `paper_not_used`), solo carta (il registro non chiede nulla),
  scansione del foglio del giorno (allegati `substitution_sheet` solo per segreteria e presidenza).
- `apps/api/src/school-settings/criteria.e2e.test.ts`: riga `substitution-signature-settings`.
- `apps/api/src/substitutions/substitutions.e2e.test.ts`, `apps/api/src/cover/*.e2e.test.ts`: le
  risposte hanno campi in più (`paperSignature`, `lessonSignedAt`, `progress`, `sheetSignatures`),
  i `toMatchObject` esistenti dovrebbero restare verdi.
- Web: `apps/web/e2e/admin.e2e.ts` › «supplenze: la scuola sceglie registro, foglio o tutti e due
  per le firme (SUB-7)».

## 4. Voce per `docs/decisions.md`

```md
## 2026-11-08: supplenze ibride, la scuola sceglie registro, foglio o tutti e due (SUB-7)

Ogni flusso con un foglio è ibrido carta/digitale e lo decide la scuola. Per le supplenze due
scelte, nel gruppo `SUBSTITUTION_SIGNATURES` (`schools.substitution_acknowledgement`,
`schools.substitution_lesson_signature`): dove si prende visione e dove si firma l'ora, `register`,
`paper` o `both`; all'inizio `both`, come funzionava il registro (vale l'una o l'altra). Il foglio
di carta resta e si parla con il registro: la segreteria o la presidenza segnano «firmato sul
foglio» (`substitution_paper_signatures`, chi e quando, in `audit_log`, si annulla con motivo e non
si cancella); il segno vale come presa visione e come firma dell'ora dove la scuola usa la carta.
Il foglio stampato scrive nella casella le firme già fatte nel registro, così sulla carta firma
solo chi non l'ha fatto; con il solo registro diventa l'elenco per la portineria senza colonna;
con la sola carta il registro non chiede al docente né la presa visione né la firma (ma non la
rifiuta: la lezione resta un atto del registro di classe). Che cosa è successo non si nasconde:
una presa visione nel registro resta «nel registro» anche se poi la scuola sceglie la carta. La
regola sta in `substitutionProgress` del dominio e l'API manda `progress` già calcolato. La
scansione del foglio firmato è facoltativa e si allega al giorno (`substitution_sheets`, allegati
`substitution_sheet`, per segreteria e presidenza). Una supplenza segnata firmata sul foglio non
si annulla, come una firmata nel registro: prima si toglie il segno.
```

## 5. Riga per `docs/devlog.md`

```md
- 2026-11-08 · SUB-7 supplenze ibride: la scuola sceglie registro, foglio o tutti e due per presa
  visione e firma dell'ora (`/school/substitution-signature-settings`, blocco «Firme delle
  supplenze»); «firmato sul foglio» segnato e annullabile da segreteria e presidenza; `progress`
  in `/me/substitutions`, nelle supplenze di classe e nel cruscotto; foglio che segna le firme già
  fatte o elenco per la portineria; scansione del foglio del giorno. Migrazioni 0182 e 0183 da
  generare/scrivere. Test: dominio 7 nuovi, web 2 nuovi, e2e API e DB da far girare con il database.
```

## 6. Da verificare e aperto

- **Da verificare (scuola/legale):** se, con la firma dell'ora «solo sul foglio», il registro
  debba anche rifiutare la firma della lezione da parte del supplente. Oggi non la rifiuta (non la
  chiede soltanto): la lezione con l'argomento è un atto del registro di classe e toglierla
  sembrava peggio. Se una scuola lo vuole, è una terza voce del gruppo.
- **Da verificare:** il valore iniziale `both` per entrambe le scelte, come chiedeva la scheda.
- **Da verificare:** chi segna «firmato sul foglio»: oggi chi ha `register.admin` (presidenza e
  segreteria didattica/amministrativa). La segreteria non vede però il cruscotto (solo presidenza):
  segna dalla lista «Supplenze del giorno», che legge le supplenze delle classi.
- La notifica `substitution` resta uguale anche con la sola carta (l'avviso c'è sempre); il testo
  non dice dove firmare. Si può aggiungere se le scuole lo chiedono.
- Gli altri flussi con un foglio (uscite, permessi, circolari) seguono la stessa idea in schede a
  parte, come dice la scheda: da scrivere in `docs/tasks/`.
- Indice di `docs/gaps.md`: aggiungere SUB-7 (fatta) e, se servono, le schede degli altri flussi.
