# Integration notes: CONF-5 (categorie di nota della scuola)

Branch card/conf-5. No migration was generated (no database touched): generate it from the
Drizzle schema (`packages/db/src/schema/register.ts`: `noteCategories`, `notes.categoryId`) with
`pnpm --filter @registro/db db:generate`, check it matches the SQL below, then add the RLS file
by hand. Then run the database tests: `packages/db/src/note-categories.test.ts` and
`apps/api/src/notes/note-categories.e2e.test.ts` (and the existing `discipline`, `statistics`,
`register` e2e suites, which now read categories).

## SQL

`0143_note_categories.sql` (what `db:generate` should produce):

```sql
CREATE TABLE "note_categories" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"label" text NOT NULL,
	"base_kind" "note_kind" NOT NULL,
	"counts_for_risk" boolean DEFAULT false NOT NULL,
	"visible_to_family" boolean DEFAULT true NOT NULL,
	"position" smallint NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "note_categories_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "note_categories_label_check" CHECK (length("note_categories"."label") between 1 and 60)
);
--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "category_id" text;--> statement-breakpoint
ALTER TABLE "note_categories" ADD CONSTRAINT "note_categories_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_category_fk" FOREIGN KEY ("school_id","category_id") REFERENCES "public"."note_categories"("school_id","id") ON DELETE no action ON UPDATE no action;
```

`0144_note_categories_rls.sql` (by hand, as `0142_availability_types_rls.sql`):

```sql
-- RLS and grants for the school's own categories of note (0143): label, choices and order
-- changed in place (every change is in audit_log), archived, never deleted. The base kind is
-- not updatable: notes already written keep their kind. notes.category_id is written once, on
-- INSERT (the table-level INSERT grant of 0003 covers the new column); no UPDATE on it.
SELECT registro_enable_tenant_rls('note_categories'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON note_categories TO registro_app;--> statement-breakpoint
GRANT UPDATE (label, counts_for_risk, visible_to_family, position, archived_at) ON note_categories TO registro_app;
```

No data migration: existing notes keep `category_id` null and count as disciplinary by `kind`,
as before. No school gets categories on its own: the presidenza adds them or asks for the two
suggested ones («Disciplinare», «Didattica»).

## docs/decisions.md entry

```md
### 2026-11-08 — Le categorie di nota sono della scuola (CONF-5)

Note di merito, compiti o materiale mancanti, annotazioni solo informative: ogni scuola usa
categorie sue. Tabella per scuola `note_categories` (nome, tipo di base, «conta come
disciplinare», «visibile alle famiglie» come valore iniziale, ordine), con RLS; si cambia, si
riordina, si mette fuori uso, non si cancella, e ogni modifica finisce in `audit_log`. Il `kind`
della nota resta il valore stabile dell'API, ricavato dalla categoria (un `kind` diverso da quello
della categoria è rifiutato, `note_kind_mismatch`); il tipo di base di una categoria non si cambia,
così le note già scritte conservano il loro. Statistiche (rischio di abbandono) e provvedimenti
disciplinari guardano «la nota conta come disciplinare» (`countsAsDisciplinary` del dominio): la
categoria se c'è, altrimenti il `kind`. Le note di prima restano senza categoria e contano come
prima. Predefinito: nessuna categoria; le due di oggi solo se la presidenza le chiede
(`POST note-categories/suggested`). I client che mandano solo `kind` continuano a funzionare.
```

## docs/devlog.md line

```md
- 8/11 — CONF-5: categorie di nota della scuola (`note_categories` con RLS, `notes.category_id`,
  `GET/POST note-categories`, suggerite solo a richiesta); `kind` ricavato dalla categoria; rischio
  di abbandono e provvedimenti contano le note «disciplinari» per la scelta della scuola; blocco in
  `/segreteria/parametri`, scelta della categoria nella nuova nota. Test: dominio (5), web (1),
  db RLS e e2e API scritti, da far girare con la migrazione 0143/0144.
```

## docs/gaps.md

CONF-5 is done: remove or mark it in the CONF list.

## Left open

- The e2e and RLS tests were written but not run (no database here): run them after the
  migration.
- `GET note-categories` is open to every staff role (`register.read`); families and students do
  not call it (the note itself carries `category.label`).
- The class notes page filter now reads «Tutte / Disciplinari / Le altre» (by
  `countsAsDisciplinary`) rather than by kind.
- The web e2e (`apps/web/e2e`) still writes notes with the two kinds: the demo school has no
  categories, so the dialog shows the old radio buttons. A web e2e with categories could be added.
- A note's colour (red) now follows `countsAsDisciplinary`, so a disciplinary-kind category the
  school marks as not counting is no longer red.
