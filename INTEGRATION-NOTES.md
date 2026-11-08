# ORA-4: note per l'integrazione

Ramo card/ora-4. Ritocchi a mano nella bozza dell'orario (scambio di due ore della stessa
classe), ore bloccate, «Rigenera» che le tiene ferme, bozza «in corso» rimessa in coda.

## Migrazione da generare

Lo schema Drizzle (`packages/db/src/schema/timetable-planning.ts`) ha già le colonne nuove di
`timetable_drafts`. Genera la migrazione con `pnpm --filter @registro/db db:generate` (rileggi
l'SQL) e aggiungi a mano la parte di grant e funzione. SQL atteso:

```sql
-- 01xx_timetable_draft_changes.sql (generata da drizzle-kit, poi rivista)
ALTER TABLE "timetable_drafts" ADD COLUMN "locked" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE "timetable_drafts" ADD COLUMN "based_on" text;--> statement-breakpoint
ALTER TABLE "timetable_drafts" ADD COLUMN "edited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "timetable_drafts" ADD COLUMN "edited_by" text;--> statement-breakpoint
ALTER TABLE "timetable_drafts" ADD CONSTRAINT "timetable_drafts_based_on_fk" FOREIGN KEY ("school_id","based_on") REFERENCES "public"."timetable_drafts"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable_drafts" ADD CONSTRAINT "timetable_drafts_edited_by_users_id_fk" FOREIGN KEY ("edited_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "timetable_drafts_running_idx" ON "timetable_drafts" USING btree ("started_at") WHERE "timetable_drafts"."status" = 'running';
```

```sql
-- 01xx_timetable_draft_changes_rls.sql (a mano, come 0137/0138)
-- La tabella ha già la RLS (0137: registro_enable_tenant_rls). INSERT è già concesso: based_on
-- e locked si scrivono all'inserimento. Si cambiano sul posto solo le ore bloccate e il ritocco.
GRANT UPDATE (locked, edited_at, edited_by) ON timetable_drafts TO registro_app;--> statement-breakpoint
-- `result` è già fra le colonne aggiornabili (0137). `based_on` resta non aggiornabile.
-- Il worker cerca le scuole con bozze rimaste «in corso» da prima di un istante, poi le rimette
-- in coda dentro ciascuna scuola (withTenant): status e started_at sono già aggiornabili.
CREATE FUNCTION registro_schools_with_stale_timetable_drafts(started_before timestamptz)
RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT d.school_id FROM timetable_drafts d
  WHERE d.status = 'running' AND d.started_at < started_before
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION registro_schools_with_stale_timetable_drafts(timestamptz) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION registro_schools_with_stale_timetable_drafts(timestamptz) TO registro_app;
```

Senza la funzione il worker fallisce al primo giro (`generateQueuedDrafts` la chiama sempre):
la migrazione va applicata insieme al codice.

Test da lanciare con il database: `packages/db/src/timetable-planning.test.ts` (nuovo caso:
`locked`/`edited_*` aggiornabili, `based_on` no, `timetable_drafts_based_on_fk` fra scuole),
`apps/api/src/timetable-planning/ora-4.e2e.test.ts` (nuovo), `drafts.e2e.test.ts` (il resoconto
del worker ha `requeued`).

## Voce per docs/decisions.md

```md
### 2026-11-08 — Ritocchi a mano e ore bloccate nella bozza dell'orario (ORA-4)

La presidenza sposta un'ora scambiandola con un'altra della **stessa classe**: così le ore di ogni
classe non cambiano mai, come nella ricerca del motore. Lo scambio si rifiuta se rompe una regola
rigida che la bozza non rompeva già (docente in due classi, ore in cui non c'è, massimo al giorno,
aule, massimo della materia al giorno), con le regole scritte come nel resoconto; le preferenze
possono peggiorare e i costi si ricontano. Il controllo è il motore stesso: `solveTimetable` con
tutte le ore fisse e zero mosse (`evaluateTimetable`), niente seconda copia delle regole. Le aule
della bozza si riabbinano ora per ora dopo ogni scambio.

Le ore bloccate sono celle di una classe (giorno, ora) salvate sulla bozza; «Rigenera» crea una
bozza nuova dai dati di oggi e passa al motore le lezioni di quelle celle come collocazioni fisse
(`fixed`), riconoscendo la lezione dalle stesse cattedre. Un'ora bloccata la cui lezione non c'è
più, o fuori dalla nuova settimana, si rifiuta prima di mettere in coda, con il motivo. Una bozza
pubblicata non si ritocca: si rigenera e si pubblica la nuova. La bozza ritoccata riscrive il suo
`result` (è un piano, non un atto): ogni scambio è in `audit_log`.

Una bozza «in corso» da oltre 10 minuti (una bozza da 5 000 000 di mosse ne chiede meno di uno)
torna in coda al giro dopo del worker: è un parametro tecnico del worker (`STALE_DRAFT_MS`), non
una scelta della scuola.
```

## Riga per docs/devlog.md

```md
- 8/11 ORA-4: nella bozza dell'orario «Sposta»/«Scambia» due ore della stessa classe (rifiutato con le regole rigide come nel resoconto: `swap_breaks_rules`), ore bloccate (`POST drafts/:id/locks`) e «Rigenera» (`POST drafts/:id/regenerate`) che le tiene ferme con le collocazioni fisse del motore (`fixed`); bozza «in corso» da oltre 10 minuti di nuovo in coda (`registro_schools_with_stale_timetable_drafts`). Dominio +8 test, e2e API nuovo (`ora-4.e2e.test.ts`), caso RLS; migrazione da generare. Aperto: e2e web del ritocco.
```

## Scelte della scuola

Nessuna scelta nuova della scuola: le regole rigide sono quelle che il motore ha già, i pesi delle
preferenze restano in `timetable_settings.weights`. Il tempo dopo cui una bozza torna in coda è un
parametro tecnico del worker.

## Aperto / da verificare

- **e2e web** (`apps/web/e2e/admin.e2e.ts`): non scritto. Per provare «Sposta», «Scambia»,
  «Blocca» e «Rigenera» serve una bozza generata, quindi il worker acceso durante Playwright (o
  una bozza già pronta nella scuola di prova `demo-school.ts`). Da aggiungere con
  `expectAccessible(page)` quando la scuola di prova ha i dati del generatore.
- Dopo uno scambio le aule di tutta la bozza si riabbinano (stesso algoritmo): un'ora non toccata
  può cambiare aula fra quelle ammesse. Se disturba, tenere le aule delle ore non toccate.
- `pnpm build` della web non lanciato in questa sessione (solo typecheck).
