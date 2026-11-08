# Integrazione di SUB-6 (branch card/sub-6)

Anticipi, entrate posticipate e uscite anticipate nel cruscotto delle supplenze. Lo schema Drizzle
è aggiornato (`packages/db/src/schema/{enums,register,class-events,schools}.ts`), ma **la
migrazione non è stata generata** (regola del compito: niente `drizzle-kit`, niente database).

## SQL da generare (`pnpm --filter @registro/db db:generate`, poi rivedere)

Il prossimo numero libero era il 0143. Va diviso in due file come 0141/0142 (struttura, poi permessi).

### 0143_cover_class_changes.sql (struttura, solo aggiunte)

```sql
ALTER TYPE "public"."class_event_kind" ADD VALUE 'late_entry';--> statement-breakpoint
ALTER TYPE "public"."class_event_kind" ADD VALUE 'early_exit';--> statement-breakpoint
CREATE TYPE "public"."substitution_kind" AS ENUM('cover', 'anticipation');--> statement-breakpoint
ALTER TABLE "substitutions" ADD COLUMN "kind" "substitution_kind" DEFAULT 'cover' NOT NULL;--> statement-breakpoint
ALTER TABLE "substitutions" ADD COLUMN "moved_slot" smallint;--> statement-breakpoint
ALTER TABLE "substitutions" ADD COLUMN "class_event_id" text;--> statement-breakpoint
ALTER TABLE "class_events" ADD COLUMN "notice_id" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "cover_anticipations" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "cover_late_entries" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "cover_early_exits" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "cover_notify_families" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "substitutions" ADD CONSTRAINT "substitutions_class_event_fk" FOREIGN KEY ("school_id","class_event_id") REFERENCES "public"."class_events"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_events" ADD CONSTRAINT "class_events_notice_fk" FOREIGN KEY ("school_id","notice_id") REFERENCES "public"."communications"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "substitutions" ADD CONSTRAINT "substitutions_anticipation_check" CHECK (("substitutions"."kind" = 'anticipation') = ("substitutions"."moved_slot" is not null and "substitutions"."class_event_id" is not null) and ("substitutions"."moved_slot" is null or "substitutions"."moved_slot" between "substitutions"."slot" + 1 and 12));
```

Controllare che il testo generato da drizzle-kit coincida (in particolare la CHECK e i nomi delle
FK); le righe esistenti di `substitutions` diventano `kind = 'cover'` e passano la CHECK.
`ALTER TYPE … ADD VALUE` va bene in transazione perché i nuovi valori non si usano nello stesso
file.

### 0144_cover_class_changes_grants.sql (permessi)

Nessuna tabella nuova, quindi nessuna nuova RLS (`substitutions`, `class_events`, `schools` ce
l'hanno già). `registro_app` ha già `SELECT, INSERT` su `substitutions` e `class_events` a livello di
tabella (0021/0029), quindi le colonne nuove si leggono e si scrivono all'inserimento. Serve solo:

```sql
-- The school's choices for the hours without a substitute (SUB-6), changed by the presidenza.
GRANT UPDATE (cover_anticipations, cover_late_entries, cover_early_exits, cover_notify_families) ON schools TO registro_app;
```

Le colonne nuove di `substitutions` e `class_events` non si aggiornano mai (atti: si annullano).
L'annullamento usa le colonne di annullamento già concesse su `substitutions`, `class_events` e
`communications`.

### Test da far girare con il database

- `apps/api/src/cover/sub-6.e2e.test.ts` (nuovo): anticipo, entrata posticipata, uscita
  anticipata, scelte della scuola, avviso alla famiglia, annullamento a cascata.
- `apps/api/src/cover/cover.e2e.test.ts`, `sub-4.e2e.test.ts`, `substitutions/*.e2e.test.ts`,
  `today/*.e2e.test.ts`, `class-events`: il cruscotto ha campi nuovi, le supplenze `kind` e
  `movedSlot`.
- `packages/db/src/rls.test.ts`: nessuna tabella nuova, ma va rilanciato.

## Voce per `docs/decisions.md`

```markdown
## 2026-11-08 — Anticipi, entrate posticipate e uscite anticipate (SUB-6)

- **Un anticipo è una supplenza** (`substitutions.kind = 'anticipation'`, `moved_slot`): chi ha
  l'ultima ora di lezione della classe quel giorno ed è libero adesso la fa nell'ora scoperta; la
  classe esce prima di quell'ultima ora, con un'annotazione `early_exit` del registro di classe
  (`class_event_id`). Annullare la supplenza annulla l'uscita e ritira l'avviso; l'uscita di un
  anticipo non si annulla da sola (`class_event_of_anticipation`). Così il supplente firma l'ora
  come ogni supplenza e il foglio firme lo dice («anticipo»).
- **Entrata posticipata e uscita anticipata sono annotazioni della classe** (`class_events`
  `late_entry`/`early_exit`, sempre con le ore), non supplenze: l'ora si risolve senza supplente,
  chi era in compresenza diventa libero (l'ora vale «fuori» come un'uscita didattica), le ore non
  sono da firmare. Si propongono solo per la prima ora della classe (o quella dopo le ore già
  posticipate) e l'ultima (o quella prima delle ore già anticipate).
- **Nel cruscotto gli anticipi sono un gruppo a parte** («Senza supplente»), sotto i disponibili: non
  contano per «contesa» né per «nessuno disponibile». Chi ha anticipato non si propone nell'ora
  lasciata.
- **Avviso alle famiglie tramite il registro** (deciso dall'umano il 7/11): appena la presidenza
  conferma, una comunicazione alla classe (famiglie e studenti) con presa visione, scritta dal
  dominio (`classChangeNotice`: classe, giorno, ora; mai il docente né il motivo); un nuovo avviso
  dello stesso tipo ritira il precedente della giornata.
- **Niente di fisso**: la scuola sceglie se usare anticipi, entrate posticipate, uscite anticipate e
  l'avviso alle famiglie (`schools.cover_*`, `GET/POST school/cover-options-settings`, blocco «Ore
  senza supplente» in `/segreteria/supplenze`); in partenza tutto acceso, come lo strumento della
  scuola.
```

## Riga per `docs/devlog.md`

```markdown
- 2026-11-08 — SUB-6: anticipi (`POST cover/anticipate`, supplenza `kind: anticipation` con
  `movedSlot` e uscita della classe), entrate posticipate e uscite anticipate (`POST cover/resolve`,
  `class_events` `late_entry`/`early_exit`) nel cruscotto, in un gruppo a parte che non conta per
  «contesa»; avviso a famiglie e studenti con presa visione; foglio firme con «anticipo», «entrata
  posticipata», «uscita anticipata» e l'elenco delle classi per la portineria; scelte della scuola
  in `GET/POST school/cover-options-settings`. Test del dominio (+8), del foglio firme (+1), e2e
  `sub-6.e2e.test.ts` (da far girare con il database). Migrazione da generare
  (`INTEGRATION-NOTES.md`).
```

## Per `docs/gaps.md`

SUB-6 è fatta: va tolta dall'elenco (o segnata fatta). Restano aperti, da valutare come schede:

- **Permessi della classe già firmati**: resta da sentire un DS se per un'uscita anticipata decisa la
  mattina servono le autorizzazioni firmate dalle famiglie (oggi basta l'avviso con presa visione).
- **Presenze degli studenti**: l'entrata posticipata e l'uscita anticipata della classe non creano
  ritardi o uscite dei singoli studenti; l'appello di quelle ore non è richiesto (`today` le salta).
  Da decidere se le presenze del giorno devono mostrarle come ore «fuori» della classe.
- **Avviso di annullamento**: quando un'entrata o un'uscita si annulla, l'avviso si ritira ma le
  famiglie non ricevono una seconda notifica che lo dice.
- **Lezione dell'anticipo**: chi anticipa firma l'ora come supplente della cattedra assente; non c'è
  ancora un modo per firmare la propria materia nell'ora anticipata (la lezione dell'ultima ora
  spostata).
- Le annotazioni `late_entry`/`early_exit` si possono scrivere anche dal registro di classe
  (`POST class-events`, con le ore), ma senza avviso alle famiglie: solo il cruscotto lo manda.
