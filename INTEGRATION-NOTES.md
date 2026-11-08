# ORA-6: lezioni contemporanee fra classi (note per l'integrazione)

Ramo card/ora-6. Nessuna migrazione generata (le genera l'integratore con `pnpm db:generate`
dallo schema Drizzle in `packages/db/src/schema/timetable-planning.ts`, poi le confronta con lo SQL
qui sotto). Ultima migrazione su main al momento: `0181_meeting_days_rls.sql`.

## SQL che serve

Migrazione della tabella (`01xx_timetable_parallel_sets.sql`), come la produce Drizzle:

```sql
CREATE TABLE "timetable_parallel_sets" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_year_id" text NOT NULL,
	"name" text NOT NULL,
	"teaching_ids" text[] NOT NULL,
	"archived_at" timestamp with time zone,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "timetable_parallel_sets_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "timetable_parallel_sets_name_check" CHECK (length("timetable_parallel_sets"."name") between 1 and 120 and cardinality("timetable_parallel_sets"."teaching_ids") between 2 and 60)
);
--> statement-breakpoint
ALTER TABLE "timetable_parallel_sets" ADD CONSTRAINT "timetable_parallel_sets_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable_parallel_sets" ADD CONSTRAINT "timetable_parallel_sets_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable_parallel_sets" ADD CONSTRAINT "timetable_parallel_sets_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "timetable_parallel_sets_year_idx" ON "timetable_parallel_sets" USING btree ("school_year_id");
```

Migrazione RLS e permessi (`01xx_timetable_parallel_sets_rls.sql`), sul modello di
`packages/db/drizzle/0142_availability_types_rls.sql`:

```sql
-- RLS and grants for the school's sets of lessons at the same time (ORA-6): renamed, changed and
-- archived in place (every change is in audit_log), never deleted.
SELECT registro_enable_tenant_rls('timetable_parallel_sets'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON timetable_parallel_sets TO registro_app;--> statement-breakpoint
GRANT UPDATE (name, teaching_ids, archived_at, updated_by, updated_at) ON timetable_parallel_sets TO registro_app;
```

Nessuna colonna nuova su tabelle esistenti. Le cattedre in `teaching_ids` non hanno chiave
esterna (array): le controlla l'API (`checkParallelPosts`), come `teaching_loads.room_ids`.

Test da far girare con il database: `packages/db/src/timetable-planning.test.ts` (nuovo caso
«keeps the lessons at the same time…») e `apps/api/src/timetable-planning/ora-6.e2e.test.ts`;
web: il test «lezioni contemporanee» in `apps/web/e2e/admin.e2e.ts`.

## Voce per `docs/decisions.md`

```markdown
## 2026-11-08: lezioni contemporanee fra classi nel generatore dell'orario (ORA-6)

Religione e attività alternativa, lingue a classi aperte e materie delle articolazioni stanno alla
stessa ora in tutte le classi del gruppo. Quali cattedre stanno insieme lo sceglie la scuola: una
tabella per anno, `timetable_parallel_sets` (nome e cattedre), che la presidenza o la segreteria
crea, cambia e archivia nel blocco «Lezioni contemporanee» del generatore. Senza gruppi il
comportamento è quello di prima. Le cattedre dello stesso gruppo di studio (`study_groups`) e della
stessa materia stanno insieme sempre, senza scelta: sono gli stessi studenti.

Nel motore un gruppo è un insieme di lezioni di classi diverse (`parallel` di `SolverInput`) con
le stesse ore settimanali: il riempimento iniziale le mette nelle ore che le classi hanno in comune,
e una mossa che tocca un'ora del gruppo scambia le stesse due ore in tutte le classi del gruppo (e
dei gruppi che incontra), quindi il gruppo si sposta intero. Ore del gruppo separate sono una regola
rigida (`parallel_apart`). Un docente in più lezioni del gruppo (un solo docente di alternativa per
due classi) conta una volta in ogni ora, anche nel controllo dei carichi prima di generare.
Le cattedre del gruppo nella stessa classe (religione e alternativa della 3ª A) diventano una
lezione sola con tutti i docenti e tutte le cattedre, come la compresenza: la pubblicazione scrive
una riga di `timetable_entries` per cattedra, la bozza mostra «Religione / Attività alternativa».
Lo scambio a mano (ORA-4) sposta il gruppo intero, o si rifiuta (`parallel_hour_missing`).

Alternativa scartata: gruppi fatti di gruppi di studio interi. Un gruppo di articolazione ha più
materie con ore diverse e non tutte vanno alla stessa ora: si scelgono le cattedre.
```

## Riga per `docs/devlog.md`

```markdown
- 8/11 ORA-6: lezioni contemporanee fra classi. Motore: insiemi `parallel` di lezioni di classi
  diverse, riempiti nelle ore comuni, mossa che sposta il gruppo intero, regola rigida
  `parallel_apart`, docente condiviso contato una volta; `prepareSolverInput` unisce le cattedre
  dello stesso gruppo di studio e materia e i gruppi della scuola (`timetable_parallel_sets`, API
  `POST timetable-generator/parallel-sets`, `…/:id`, `…/:id/archive`; blocco «Lezioni
  contemporanee»); lo scambio a mano sposta il gruppo. Test: 5 del motore, 6 del dominio delle
  bozze, db, e2e API e web. Migrazioni da generare (tabella + RLS). Aperto: cattedre con
  compresenza nei gruppi, articolazioni con ore diverse, un'aula per lezione unita.
```

## Rimasto aperto

- **Cattedre con compresenza in un gruppo** (`parallel_codocent`): una cattedra curricolare con
  compresenza ITP ha le ore divise in due lezioni; per ora non può stare in un gruppo (problema
  in italiano prima di generare, e il dialogo non offre le cattedre di compresenza). Per le
  articolazioni dei tecnici con laboratorio serve decidere se si allineano le ore in compresenza
  con quelle in compresenza dell'altra articolazione.
- **Articolazioni con ore diverse**: tutte le lezioni di un gruppo hanno le stesse ore settimanali
  (`parallel_hours_mismatch`). Se l'articolazione A ha Elettrotecnica 4 + Sistemi 2 e la B
  Informatica 6, la scuola oggi fa due gruppi a ore uguali; il modello generale («6 ore della classe
  divise, ciascun gruppo le riempie con le sue materie») è una scheda a parte.
- **Aule nella lezione unita**: religione e alternativa nella stessa classe diventano una lezione
  con l'unione delle aule ammesse, e il motore le dà **un'aula** per ora. Se servono due aule
  (l'alternativa in biblioteca e la religione in classe va bene; due laboratori no) il modello va
  esteso: un'aula per cattedra.
- Blocco e massimo al giorno della lezione unita: quelli della prima cattedra (di solito 1 ora).
- Il blocco «Lezioni contemporanee» offre tutte le cattedre con una ricerca: con centinaia di
  cattedre potrebbe servire un filtro per classe o per gruppo di studio.

## Da verificare

- Che la scuola voglia sempre insieme le cattedre dello **stesso gruppo di studio e stessa
  materia** in classi diverse (regola fissa, non un parametro: sono gli stessi studenti con lo
  stesso docente). Se una scuola registra gruppi di studio «di comodo» con cattedre separate in
  ore diverse, servirebbe un'opzione per spegnerla.
- Normativa sull'ora di religione e alternativa (stessa ora per chi si avvale e chi no, uscita
  anticipata o ingresso posticipato per chi esce da scuola): oggi è una scelta della scuola che
  crea il gruppo; se l'ora di religione va messa in prima o ultima ora per chi esce, servirebbe una
  preferenza del motore (non fatta).
