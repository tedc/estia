# Note di integrazione: SCR-1 (ricalcolo delle proposte dopo l'apertura)

Ramo card/scr-1. Nessuna migrazione generata (vietato in questo ramo): lo schema Drizzle è
già aggiornato, la migrazione va generata con `pnpm --filter @registro/db db:generate` e
confrontata con lo SQL qui sotto, poi la parte RLS/grant in un file a sé.

## SQL necessario

Colonne (migrazione generata da drizzle-kit, numero successivo all'ultima, oggi 0166):

```sql
ALTER TABLE "schools" ADD COLUMN "scrutiny_recompute_keeps_edited" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "scrutiny_grades" ADD COLUMN "recomputed_at" timestamp with time zone;
```

Grant (migrazione scritta a mano, come `0164_assessment_kinds_groups_rls.sql`; nessuna tabella
nuova, quindi niente `registro_enable_tenant_rls`: `scrutiny_grades` e `schools` hanno già la
RLS, 0018 e 0003):

```sql
-- SCR-1: the council chair recalculates the proposals of an open scrutinio
-- (POST /scrutinies/:id/recompute, audited): the average follows the grades recorded or
-- cancelled after the opening, with the time of the recalculation. A closed scrutinio stays
-- frozen by guard_scrutiny_open (0018), which already fires on every UPDATE of scrutiny_grades.
GRANT UPDATE (average, recomputed_at) ON scrutiny_grades TO registro_app;--> statement-breakpoint
-- The school's choice: a proposal a teacher changed by hand stays (default) or is replaced.
GRANT UPDATE (scrutiny_recompute_keeps_edited) ON schools TO registro_app;
```

`SELECT`/`INSERT` su `scrutiny_grades` e `SELECT` su `schools` ci sono già (0018, 0003): le
colonne nuove sono lette senza altri grant.

Test da far girare con il database di test:

- `packages/db/src/scrutiny-recompute.test.ts` (grant, isolamento tra scuole, congelamento);
- `apps/api/src/scrutiny/scr-1.e2e.test.ts` (spec della scheda senza skip, più il blocco con la
  scelta `recomputeKeepsEdited: false`);
- `apps/api/src/school-settings/criteria.e2e.test.ts` (ora con `recomputeKeepsEdited`);
- `apps/web/e2e/admin.e2e.ts` › «parametri: la presidenza sceglie cosa fa il ricalcolo…».

## Voce per docs/decisions.md

```md
### 2026-11-08: ricalcolo delle proposte dello scrutinio (SCR-1)

Le proposte si calcolano all'apertura dello scrutinio; un voto messo o annullato dopo cambia
medie e proposte solo quando chi presiede il consiglio (coordinatore o presidenza) le ricalcola
con `POST /scrutinies/:id/recompute`, mai da solo: il tabellone non cambia sotto gli occhi del
consiglio. Le medie seguono sempre i voti; la proposta che un docente ha già scritto resta
com'è oppure è sostituita da quella calcolata: è una scelta della scuola
(`schools.scrutiny_recompute_keeps_edited`, `recomputeKeepsEdited` di
`/school/scrutiny-settings`, vero all'inizio), non fissata nel codice. «Scritta dal docente»
vuol dire `scrutiny_grades.updated_by` valorizzato; quando la scuola sostituisce, `updated_by` e
`updated_at` tornano vuoti e il valore di prima resta in `audit_log` (`scrutiny.recompute`, con
ogni cambio da/a). L'ora dell'ultimo ricalcolo è `scrutiny_grades.recomputed_at`, congelata con
il resto dalla chiusura. Lo scrutinio chiuso non si ricalcola (`scrutiny_closed`).
```

## Riga per docs/devlog.md

```md
- 2026-11-08 · SCR-1: `POST scrutinies/:id/recompute` (chi presiede; `scrutiny_closed` dopo la chiusura) ricalcola medie e proposte con `recomputeProposal` del dominio; la scuola sceglie se le proposte scritte dal docente restano o sono sostituite (`schools.scrutiny_recompute_keeps_edited`, blocco «Scrutini» nei parametri, che ora mostra anche soglia di arrotondamento e massimo di materie per la sospensione); `scrutiny_grades.recomputed_at` e pulsante «Ricalcola le proposte» sul tabellone. Spec scr-1 senza skip; migrazione da generare (colonne + `GRANT UPDATE (average, recomputed_at)`). Test dominio 496 verdi, db/e2e saltati senza database.
```

## Aperto / Da verificare

- **Da verificare** (scuola): se il ricalcolo debba tenere le proposte già scritte dal docente.
  Default «restano» (come la spec della scheda); la scuola può scegliere «sono sostituite».
- Il ricalcolo aggiorna solo le righe già nello scrutinio: uno studente iscritto o una cattedra
  aggiunta dopo l'apertura non entrano. Se serve, scheda nuova (riguarda anche gli esiti e le
  carenze già decisi).
- Le medie di apertura e ricalcolo contano tutti i voti del periodo (non filtrano per tipo di
  verifica): invariato rispetto a prima.
- Il blocco «Scrutini» in `/segreteria/parametri` è nuovo: prima soglia e massimo di materie si
  cambiavano solo con l'API. In `docs/gaps.md` va chiusa SCR-1.
- Il pulsante «Ricalcola le proposte» si vede a coordinatore e presidenza (`canClose`); l'API
  decide comunque (`council_chair_required`).
