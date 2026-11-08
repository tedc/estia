# Integration notes — SCR-3 (tabellone pubblicato alle famiglie)

Branch card/scr-3. Nessuna migrazione generata: lo schema Drizzle è cambiato in
`packages/db/src/schema/scrutiny.ts` e `packages/db/src/schema/schools.ts`. Generare con
`pnpm --filter @registro/db db:generate` (numerazione dopo l'ultima di `main`, oggi 0166) e
confrontare con l'SQL qui sotto; poi la migrazione RLS/grant scritta a mano.

## SQL atteso

### 0167_tabellone.sql (generata da drizzle-kit, da confrontare)

```sql
ALTER TABLE "schools" ADD COLUMN "tabellone_suspension" text DEFAULT 'shown' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "tabellone_visible_days" smallint;--> statement-breakpoint
ALTER TABLE "scrutinies" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "scrutinies" ADD COLUMN "published_by" text;--> statement-breakpoint
ALTER TABLE "scrutinies" ADD CONSTRAINT "scrutinies_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_tabellone_check" CHECK ("schools"."tabellone_suspension" in ('shown', 'pending') and ("schools"."tabellone_visible_days" is null or "schools"."tabellone_visible_days" between 1 and 366));--> statement-breakpoint
ALTER TABLE "scrutinies" ADD CONSTRAINT "scrutinies_published_check" CHECK ("scrutinies"."published_at" is null or ("scrutinies"."closed_at" is not null and "scrutinies"."published_by" is not null and "scrutinies"."published_at" >= "scrutinies"."closed_at"));
```

### 0168_tabellone_rls.sql (a mano)

Nessuna tabella nuova: `scrutinies` e `schools` hanno già la RLS (0018, 0001), quindi niente
`registro_enable_tenant_rls`. Servono i grant di colonna e il blocco della pubblicazione (una volta,
mai ritirata), come `registro_guard_scrutiny_close` in 0018.

```sql
-- The tabellone published to the families (SCR-3): a fact on the scrutinio, who and when, once,
-- after closing (check scrutinies_published_check); never withdrawn nor rewritten.
GRANT UPDATE (published_at, published_by) ON scrutinies TO registro_app;--> statement-breakpoint
CREATE FUNCTION registro_guard_tabellone_publish() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.published_at IS NOT NULL THEN
    RAISE EXCEPTION 'tabellone already published' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_tabellone_publish BEFORE UPDATE OF published_at, published_by ON scrutinies
FOR EACH ROW EXECUTE FUNCTION registro_guard_tabellone_publish();--> statement-breakpoint
-- The school's choices on the tabellone: changed by the presidenza
-- (POST /school/tabellone-settings), every change in audit_log.
GRANT UPDATE (tabellone_suspension, tabellone_visible_days) ON schools TO registro_app;
```

Il messaggio `tabellone already published` è quello atteso da `packages/db/src/tabellone.test.ts`.
`guard_scrutiny_close` (0018) scatta solo su `closed_at, closed_by`: aggiornare `published_at` su
uno scrutinio chiuso non lo tocca; `guard_scrutiny_open` è solo su `scrutiny_grades` e
`scrutiny_students`. Da verificare dopo la migrazione: `SELECT … FOR UPDATE` su `scrutinies` da
`registro_app` (lo usa `publish`) funziona già, perché il ruolo ha `UPDATE` su alcune colonne.

## Test da lanciare con il database

- `pnpm --filter @registro/api exec vitest run src/scrutiny` (la specifica `scr-3.e2e.test.ts`
  non è più saltata; restano verdi `outcomes.e2e.test.ts` › `not_your_class` e
  `families.e2e.test.ts` › `not_your_student`, non toccati).
- `pnpm --filter @registro/db test` (`packages/db/src/tabellone.test.ts`).
- Playwright: `apps/web/e2e/admin.e2e.ts` › «parametri: la presidenza sceglie come il tabellone
  mostra il giudizio sospeso».

Nella specifica ho cambiato solo il titolo del `describe` («… for the families …», per stare in
una riga con `skipIf`), tolto il commento `// TASK SCR-3` e aggiunto due casi: ripubblicazione
rifiutata (`outcomes_already_published`) con `publishedAt` nel board, e le scelte della scuola.

## Voce per docs/decisions.md

```markdown
### 2026-11-08 — Il tabellone pubblicato alle famiglie (SCR-3)

Il presidente del consiglio (coordinatore o presidenza) pubblica il tabellone dello scrutinio
finale chiuso con `POST /scrutinies/:id/publish`: una volta, chi e quando in `scrutinies.published_at`
e `published_by`, mai ritirato né riscritto (trigger), riga in `audit_log`. Famiglie, studenti e
docenti della classe lo leggono con `GET /classes/:id/published-outcomes`: solo nome, cognome ed
esito (Garante privacy, «La scuola a prova di privacy»): mai voti, medie, crediti, carenze né il
motivo di una non ammissione; l'anno non valido per le assenze si legge «non ammesso». Dopo il
completamento di settembre il tabellone mostra l'esito deciso. Due scelte sono della scuola
(`GET/POST /school/tabellone-settings`, blocco in `/segreteria/parametri`): come compare il giudizio
sospeso prima di settembre (`shown` «sospensione del giudizio», senza materie, all'inizio; oppure
`pending` «esito in attesa») e per quanti giorni il tabellone resta visibile (all'inizio senza
limite). **Da verificare**: quale lettura del giudizio sospeso indica il Garante e se c'è un
periodo massimo di pubblicazione da proporre come valore iniziale.
```

## Riga per docs/devlog.md

```markdown
- 2026-11-08 — SCR-3: tabellone pubblicato alle famiglie. `POST scrutinies/:id/publish` (una volta,
  scrutinio finale chiuso), `GET classes/:id/published-outcomes` (solo esito), scelte della scuola in
  `/school/tabellone-settings` (giudizio sospeso, giorni di pubblicazione); dominio
  `publishedOutcome`/`tabelloneVisible` (+7 test), specifica e2e attiva, test RLS e Playwright
  scritti (da lanciare con il database). Migrazione da generare (colonne su `scrutinies` e
  `schools`, grant e trigger in INTEGRATION-NOTES.md).
```

## Aperto

- **Da verificare** (legale): lettura del giudizio sospeso sul tabellone e durata della
  pubblicazione secondo il Garante; i valori iniziali (`shown`, senza limite) sono una proposta.
- Nessuna notifica alle famiglie alla pubblicazione: si potrebbe aggiungere un tipo di notifica
  (`outcomes_published`) con le preferenze della scuola; non fatto per non allargare la scheda.
- La famiglia vede il tabellone della classe in cui lo studente è iscritto **oggi**
  (`requireClassReadAccess`): dopo il passaggio di classe di settembre il tabellone dell'anno
  prima non è più raggiungibile da lì (resta la pagella).
- `docs/gaps.md`: chiudere SCR-3.
