# Note di integrazione: ORD-2 (ordini di scuola come dati)

Ramo di lavoro isolato. Da integrare a cura di chi unisce i rami; questo file non va unito in `main`.

## Migrazioni

| File                                                | Cosa                                                                 |
|-----------------------------------------------------|----------------------------------------------------------------------|
| `packages/db/drizzle/0284_ord_2_school_levels.sql`  | tipo `school_level`, colonne su `campuses` e `class_groups`, unicità e controllo nuovi |
| `packages/db/drizzle/meta/0284_snapshot.json`       | istantanea di drizzle-kit                                            |
| `packages/db/drizzle/meta/_journal.json`            | voce `0284_ord_2_school_levels`                                      |

Generata con `pnpm --filter @registro/db db:generate --name ord_2_school_levels` (nessun database), poi
riordinata e commentata a mano. Nessuna tabella nuova: niente migrazione RLS (`--custom`); i grant di
`0003_core_rls.sql` sono a livello di tabella (`SELECT, INSERT, UPDATE`) e coprono le colonne nuove.

Se un altro ramo ha già preso il numero 0284: rinumerare il file SQL, la sua istantanea e la voce del
journal (`idx`, `tag`), poi rilanciare `pnpm --filter @registro/db db:generate` e verificare che dica
«No schema changes». Se l'istantanea precedente è cambiata, rigenerare la migrazione da capo sul ramo
integrato e rimettere a mano i commenti e l'ordine delle istruzioni qui sotto.

## Che cosa lanciare

```sh
pnpm install
pnpm --filter @registro/client generate   # se l'OpenAPI di main è cambiata nel frattempo
docker compose up -d                      # Postgres di sviluppo, per i test RLS e gli e2e
pnpm check
pnpm build
```

Nel ramo `pnpm check` è verde **senza database** (i test con il database sono saltati: nessun
`TEST_DATABASE_URL` nella copia di lavoro). Da far girare con il database, dopo la migrazione:

- `packages/db/src/core-model.test.ts` › «school levels of the classes (ORD-2)»;
- `apps/api/src/structure/school-levels.e2e.test.ts` (le due «1 A» di ordini diversi nello stesso anno);
- tutti gli e2e esistenti: le classi create senza ordine devono restare della secondaria di secondo
  grado e chiamarsi come prima («4ª B»).

## Il SQL da rivedere (non solo additivo: serve il sì dell'umano)

```sql
-- ORD-2: the school level (ordine di scuola) on the class, with the plesso as starting value.
-- Not only additive (decided by the human in ORD-1, 20/11/2026): the uniqueness of the classes
-- gains the school level, `level` becomes nullable for the infanzia only and its range depends
-- on the school level. Every class already there is of the superiori and keeps 1–5, so every
-- existing row satisfies the new constraints: nothing to fix before them (docs/rules/database.md
-- rule 10). No new table: the grants of 0003_core_rls.sql (table-level UPDATE) cover the columns.
CREATE TYPE "public"."school_level" AS ENUM('infanzia', 'primaria', 'secondaria_primo_grado', 'secondaria_secondo_grado', 'cpia_alfabetizzazione', 'cpia_primo_livello', 'adulti_secondo_livello');--> statement-breakpoint
-- The plesso may say its level (null = several levels or not said).
ALTER TABLE "campuses" ADD COLUMN "school_level" "school_level";--> statement-breakpoint
-- Every existing class becomes secondaria di secondo grado through the default.
ALTER TABLE "class_groups" ADD COLUMN "school_level" "school_level" DEFAULT 'secondaria_secondo_grado' NOT NULL;--> statement-breakpoint
-- A section of the infanzia has no year of course.
ALTER TABLE "class_groups" ALTER COLUMN "level" DROP NOT NULL;--> statement-breakpoint
-- Uniqueness: (school, year, level, section) becomes (school, year, school level, level,
-- section). The old key was stricter, so existing rows cannot collide. NULLS NOT DISTINCT keeps
-- two sections «A» of the infanzia (level null) of the same year from both existing (PG 15+).
ALTER TABLE "class_groups" DROP CONSTRAINT "class_groups_name_unique";--> statement-breakpoint
ALTER TABLE "class_groups" ADD CONSTRAINT "class_groups_name_unique" UNIQUE NULLS NOT DISTINCT("school_id","school_year_id","school_level","level","section");--> statement-breakpoint
-- Years of course by school level (packages/domain/src/school-levels.ts › SCHOOL_LEVEL_YEARS):
-- infanzia none, primaria 1–5, media 1–3, superiori 1–5, CPIA alfabetizzazione 1–2 (A1, A2),
-- CPIA primo livello 1–2 (periods), adult second level 1–3 (periods). `level is not null` is
-- written out: a CHECK that is NULL passes (rule 9). A school level added later to the enum fails
-- this check until a migration gives it its range.
ALTER TABLE "class_groups" DROP CONSTRAINT "class_groups_level_check";--> statement-breakpoint
ALTER TABLE "class_groups" ADD CONSTRAINT "class_groups_level_check" CHECK (("class_groups"."school_level" = 'infanzia' and "class_groups"."level" is null) or ("class_groups"."level" is not null and (
        ("class_groups"."school_level" in ('primaria', 'secondaria_secondo_grado') and "class_groups"."level" between 1 and 5)
        or ("class_groups"."school_level" = 'secondaria_primo_grado' and "class_groups"."level" between 1 and 3)
        or ("class_groups"."school_level" in ('cpia_alfabetizzazione', 'cpia_primo_livello') and "class_groups"."level" between 1 and 2)
        or ("class_groups"."school_level" = 'adulti_secondo_livello' and "class_groups"."level" between 1 and 3))));
```

### Che cosa fa, in italiano semplice

1. Crea l'elenco degli ordini di scuola (infanzia, primaria, media, superiori, tre percorsi del CPIA e
   degli adulti). Si potranno aggiungere voci, mai rinominarle.
2. Il **plesso** può dire il suo ordine. Facoltativo: vuoto vuol dire «più ordini» o «non detto». Serve
   solo come valore iniziale delle classi nuove di quel plesso.
3. Ogni **classe** riceve il suo ordine. Le classi che ci sono oggi diventano tutte «secondaria di
   secondo grado», come deciso in ORD-1: nessun dato da sistemare a mano.
4. L'**anno di corso** può restare vuoto, ma solo per una sezione dell'infanzia (che non ha anno).
5. L'**unicità** cambia: prima non potevano esistere due «1 A» nello stesso anno della stessa scuola;
   ora possono, se sono di ordini diversi (la «1 A» della primaria e quella della media di un
   comprensivo). Due «1 A» dello stesso ordine restano vietate, e anche due sezioni «Girasoli»
   dell'infanzia nello stesso anno (`NULLS NOT DISTINCT`).
6. Il **controllo degli anni** dipende dall'ordine: primaria 1–5, media 1–3, superiori 1–5,
   alfabetizzazione del CPIA 1–2 (A1 e A2), primo livello del CPIA 1–2 (primo e secondo periodo
   didattico), secondo livello degli adulti 1–3 (tre periodi didattici, DPR 263/2012; da verificare con
   ORD-23 e ORD-30).

Perché è sicura sui dati di oggi: tutte le righe esistenti hanno `level` fra 1 e 5 e prendono
`secondaria_secondo_grado`, quindi passano il controllo nuovo; la chiave nuova contiene quella vecchia
più una colonna con un valore solo, quindi nessuna riga esistente entra in conflitto.

### Punti da guardare nella revisione

- **Fra `DROP` e `ADD` dei vincoli** non c'è unicità per un istante: va bene solo se la migrazione gira
  in una transazione. `packages/db/src/migrator.ts` apre `begin` … `commit` per ogni migrazione
  (solo gli `ALTER TYPE … ADD VALUE` vanno prima: qui non ce ne sono, il tipo è creato con
  `CREATE TYPE`, quindi usarne un valore come default nella stessa transazione è ammesso).
- **`NULLS NOT DISTINCT`** vuole Postgres 15 o più (lo sviluppo usa `postgres:18`; verificare la
  produzione).
- **`DEFAULT 'secondaria_secondo_grado'` resta** sulla colonna: chi inserisce classi senza dire l'ordine
  (passaggio d'anno in `secretariat.service.ts`, `seed-dev.ts`, i test) continua a creare classi delle
  superiori. L'API, in creazione, lo scrive sempre esplicitamente.
- **Il nome del vincolo di unicità non cambia** (`class_groups_name_unique`): chi lo cerca nei messaggi
  di errore continua a trovarlo. L'API risponde 409 `already_exists` come prima.
- **Enum nuovo e CHECK**: un ordine aggiunto domani all'enum non passa il controllo finché una
  migrazione non gli dà gli anni. È voluto.
- `ALTER COLUMN level DROP NOT NULL` non riscrive la tabella; `ADD COLUMN … DEFAULT … NOT NULL` con una
  costante non la riscrive (Postgres 11+). La `ADD CONSTRAINT … UNIQUE` costruisce un indice e la
  `CHECK` legge tutte le righe: con poche migliaia di classi è immediato.

## Contratti e API (compatibilità)

- In aggiunta: `schoolLevel` in `ClassSchema` (stringa, il client tollera valori nuovi) e in
  `CreateClassSchema` (facoltativo); `CampusSchema` (`GET /campuses` restituisce anche `schoolLevel`);
  `CreateCampusSchema.schoolLevel` facoltativo; `POST /classes/:id/school-level`,
  `POST /campuses/:id/school-level`; codici `school_level_required` (400), `class_year_invalid` (422),
  `class_without_year` (422, scrutinio di una sezione dell'infanzia),
  `rollover_school_level_unsupported` (422).
- **Da notare**: `ClassSchema.level` e `MandatoryHoursSchema.level` diventano `number | null` (null solo
  per l'infanzia). Per una scuola delle superiori non arriva mai `null`, ma il tipo TypeScript del
  client cambia. `CreateClassSchema.level` diventa facoltativo/nullable: i client di oggi che lo mandano
  funzionano come prima.
- `packages/client/src/paths.ts` rigenerato.

## Rischi e cose rimaste ad altre schede

- **Passaggio d'anno** (`secretariat.service.ts`): rifiuta, con `rollover_school_level_unsupported`,
  un anno con classi di ordini diversi dalle superiori. Per le superiori resta identico. ORD-7.
- **Nomi delle classi** fuori da `structure.service.ts` e dai servizi toccati (circa 25 posti scrivono
  ancora `` `${level}ª ${section}` ``): per una sezione dell'infanzia verrebbe «nullª A». Il nome
  giusto sta in `classLabel()` di `packages/domain/src/school-levels.ts`; usarlo ovunque è ORD-4.
- **Import CSV** (`readClass`, «1–5 + lettera») cerca la classe per anno e sezione senza ordine: in un
  comprensivo con due «1 A» può scegliere quella sbagliata. ORD-4.
- **Libri di testo**: le adozioni sono per anno di corso e sezione senza ordine; le sezioni
  dell'infanzia sono escluse dal prospetto dei costi. ORD-26.
- **Ore obbligatorie e scrutinio**: valgono ancora le regole delle superiori per ogni ordine con un anno
  di corso (ORD-3, ORD-6, ORD-9); l'infanzia non ha ore obbligatorie e non ha scrutinio.
- **Età dei bambini dell'infanzia** (sezioni miste 3, 4 e 5 anni): resta sullo studente (data di
  nascita), nessuna modifica ora; da riprendere in ORD-20.
- La webapp mostra gli anni 1–5 per ogni ordine (niente regole nella web): l'API rifiuta la 4ª della
  media con un messaggio chiaro.

## Voce per `docs/decisions.md` (da incollare)

```markdown
## 20/11/2026: ORD-1, dove sta l'ordine di scuola e l'unicità delle classi

Decisione dell'umano. Il registro serve ogni ordine di scuola, anche più ordini nella stessa scuola.

- **L'ordine si scrive sulla classe** (`class_groups.school_level`). Il plesso può dire il suo
  (`campuses.school_level`, facoltativo): è solo il valore iniziale delle classi nuove del plesso. Una
  classe creata senza ordine prende quello del plesso, poi l'unico che la scuola usa; con più ordini la
  segreteria lo sceglie.
- **Vocabolario**, solo in aggiunta come ogni enumerato (`packages/domain/src/vocabulary.ts` ›
  `SCHOOL_LEVELS`): `infanzia`, `primaria`, `secondaria_primo_grado`, `secondaria_secondo_grado`,
  `cpia_alfabetizzazione`, `cpia_primo_livello`, `adulti_secondo_livello`. I client tollerano valori
  sconosciuti.
- **Unicità delle classi**: (scuola, anno, ordine, anno di corso, sezione), con `NULLS NOT DISTINCT`.
  Migrazione non solo additiva, approvata dall'umano con il SQL rivisto (ORD-2, `0284_ord_2_school_levels.sql`).
- **Dati di oggi**: tutte le classi esistenti diventano secondaria di secondo grado.
- **Infanzia**: la sezione non ha anno di corso (`level` vuoto solo per l'infanzia, controllo nel
  database); le sezioni miste di 3, 4 e 5 anni si leggono dall'età sullo studente (ORD-20).
- **Anni per ordine**: primaria 1–5, secondaria di primo grado 1–3, di secondo grado 1–5; CPIA
  alfabetizzazione 1–2 (A1, A2), CPIA primo livello 1–2 (primo e secondo periodo didattico), adulti
  secondo livello 1–3 (tre periodi didattici, DPR 263/2012): un `level` per periodo, da verificare con
  ORD-23 e ORD-30.
```
