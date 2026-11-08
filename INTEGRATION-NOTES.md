# INTEGRATION-NOTES — DEL-2 (presenze per punto all'ordine del giorno)

Branch card/del-2. Nessun database toccato: la migrazione va generata e rivista dall'integratore.

## SQL necessario

Solo colonne nuove, nullable, su una tabella che ha già RLS (`meeting_attendance`, 0062): niente
tabelle nuove, niente `registro_enable_tenant_rls`. Le righe esistenti restano valide (`null` =
presente o assente per tutta la seduta, come prima).

```sql
-- 0192_meeting_attendance_movements.sql (numero indicativo: il prossimo libero)
ALTER TABLE "meeting_attendance" ADD COLUMN "left_before_agenda_item_id" text;--> statement-breakpoint
ALTER TABLE "meeting_attendance" ADD COLUMN "arrived_at_agenda_item_id" text;--> statement-breakpoint
ALTER TABLE "meeting_attendance" ADD CONSTRAINT "meeting_attendance_left_item_fk"
  FOREIGN KEY ("school_id","left_before_agenda_item_id")
  REFERENCES "public"."agenda_items"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_attendance" ADD CONSTRAINT "meeting_attendance_arrived_item_fk"
  FOREIGN KEY ("school_id","arrived_at_agenda_item_id")
  REFERENCES "public"."agenda_items"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_attendance" ADD CONSTRAINT "meeting_attendance_movement_check"
  CHECK ("meeting_attendance"."present" or ("meeting_attendance"."left_before_agenda_item_id" is null and "meeting_attendance"."arrived_at_agenda_item_id" is null));
```

```sql
-- 0193_meeting_attendance_movements_grants.sql
-- The app rewrites the attendance at the meeting (until the minutes are approved): the two new
-- columns join the ones it already updates (0062). SELECT and INSERT are already granted.
GRANT UPDATE (left_before_agenda_item_id, arrived_at_agenda_item_id) ON meeting_attendance TO registro_app;
```

Verificare con `drizzle-kit generate` che i nomi dei vincoli coincidano con lo schema
(`packages/db/src/schema/bodies.ts`); poi lanciare `apps/api/src/deliberations/del-2.e2e.test.ts`,
`deliberations.e2e.test.ts`, `bodies.e2e.test.ts` e `conf-8.e2e.test.ts` con il database di test.

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Presenze per punto all'ordine del giorno (DEL-2)

Chi esce durante una seduta o arriva in ritardo si segna sulla sua presenza con il punto prima del
quale esce (`left_before_agenda_item_id`) o al quale entra (`arrived_at_agenda_item_id`), due
colonne di `meeting_attendance` invece di una tabella di movimenti: una persona entra al più una
volta e esce al più una volta, e la presenza resta una riga per convocato. La delibera calcola il
numero legale e il tetto dei votanti con i presenti al suo punto (`presentCountAtItem` nel
dominio); `presentCount` della delibera resta il dato fissato al voto. La bozza del verbale scrive
«X esce prima del punto N» ed «entra al punto N» all'inizio del punto. Non è una scelta della
scuola: il numero legale si verifica al momento del voto (quorum strutturale), quindi nessun
parametro. Chi entra ed esce più volte non è ancora rappresentato.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — DEL-2: presenze per punto all'ordine del giorno. Due colonne su `meeting_attendance` (punto di uscita e di entrata), la delibera conta i presenti al suo punto, `presentCount` per punto in `GET body-meetings/:id`, il verbale in bozza dice chi esce ed entra, colonne «Entra al punto»/«Esce prima del punto» nella seduta. Test del dominio verdi; e2e `del-2.e2e.test.ts` (5 casi) da lanciare con il database dopo la migrazione.
```

## `docs/gaps.md`

Chiudere la riga di DEL-2.

## Aperto / Da verificare

- **Da verificare**: entrate e uscite multiple della stessa persona (esce al punto 2, rientra al
  4) non sono rappresentate: servirebbe una tabella di movimenti. Per ora il caso si registra
  con l'uscita più restrittiva; valutare se una scuola ne ha bisogno.
- **Da verificare**: nessun parametro della scuola, perché il numero legale al momento del voto è
  di legge (art. 37 d.lgs. 297/1994 e regolamenti); se un regolamento d'istituto contasse la
  presenza all'appello iniziale per tutta la seduta, diventerebbe un gruppo di `criteria.ts`.
- Il blocco della seduta nella web mostra le due colonne solo se l'ordine del giorno ha almeno
  due punti (al primo punto si è presenti o assenti).
- `GET body-meetings/:id` ha campi nuovi nella risposta (`agenda[].presentCount`,
  `attendance[].leftBeforeAgendaItemId`, `attendance[].arrivedAtAgendaItemId`): solo aggiunte.
