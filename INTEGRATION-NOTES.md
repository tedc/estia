# PRV-1 — note per l'integrazione

Branch card/prv-1. Solo lo schema Drizzle è cambiato: la migrazione va generata
(`pnpm --filter @registro/db db:generate`, poi rivista) e va scritta a mano quella dei permessi.
Nessun database è stato toccato; i test con database (db, e2e dell'API) sono scritti ma saltati qui.

## SQL atteso

Migrazione dello schema (quella che genera drizzle-kit dovrebbe coincidere):

```sql
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'assessment';--> statement-breakpoint
CREATE TYPE "public"."assessment_paper_release" AS ENUM('day_after', 'assessment_day', 'never');--> statement-breakpoint
ALTER TABLE "assessments" ADD COLUMN "papers_released_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "assessments" ADD COLUMN "papers_released_by" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "assessment_paper_release" "assessment_paper_release" DEFAULT 'day_after' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "assessment_paper_class_teachers_read" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_papers_released_by_users_id_fk" FOREIGN KEY ("papers_released_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_papers_released_check" CHECK (("assessments"."papers_released_at" is null) = ("assessments"."papers_released_by" is null));
```

Migrazione dei permessi (a mano, sul modello di `0164_assessment_kinds_groups_rls.sql`). Nessuna
tabella nuova, quindi niente `registro_enable_tenant_rls`: `assessments` e `attachments` hanno già
RLS, `SELECT, INSERT` e i loro grant.

```sql
-- PRV-1: the paper of an assessment is shown to the class once, by its teacher or the
-- presidenza (POST /assessments/:id/release-papers, audited); never unset by the app.
GRANT UPDATE (papers_released_at, papers_released_by) ON assessments TO registro_app;--> statement-breakpoint
-- From when the paper may be shown, and whether the colleagues read it before: the school's
-- choice, changed by the presidenza (POST /school/assessment-paper-settings, audited).
GRANT UPDATE (assessment_paper_release, assessment_paper_class_teachers_read) ON schools TO registro_app;
```

Attenzione: `ALTER TYPE … ADD VALUE` non si usa nella stessa transazione in cui si usa il valore;
qui nessuna istruzione lo usa (come in `0110_albo_originals.sql`).

## Test da far girare con il database

- `packages/db/src/assessment-papers.test.ts` (default della scuola, vincolo «insieme o nessuno»,
  la data della verifica non si riscrive, isolamento degli allegati tra scuole).
- `apps/api/src/agenda/prv-1.e2e.test.ts` (allegati `.json` e PDF, chi legge prima e dopo, rilascio
  troppo presto / due volte / di un altro docente, scelte della scuola, verifica annullata).
- `apps/api/src/school-settings/criteria.e2e.test.ts` (nuova riga `assessment-paper-settings`).
- Web, Playwright: `apps/web/e2e/teacher.e2e.ts` («allega alla verifica la prova del
  compositore») e `apps/web/e2e/admin.e2e.ts` («parametri: … la prova di una verifica»). Non
  eseguiti: il primo programma una verifica nel prossimo giorno di scuola e conta che i limiti della
  scuola di prova la ammettano.

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — La prova della verifica: riservata fino a dopo la verifica, poi la mostra il docente (PRV-1)

Il file della prova fatta con il compositore (`.json` di «Scarica», PDF della stampa, Word) si
allega alla verifica programmata come allegato `assessment`, anche più file (completa e
semplificata). Prima che il docente la mostri la leggono solo il docente della verifica e la
presidenza (capacità `presidenza`), non la segreteria né gli altri docenti; studenti e famiglie
mai, perché la prova non deve uscire prima del giorno. Il docente (o la presidenza) la mostra alla
classe una volta (`assessments.papers_released_at`/`_by`, in `audit_log`), non si ritorna indietro:
un file si può sempre ritirare. Da quando si può mostrare e se i colleghi della classe la leggono
prima sono scelte della scuola (`schools.assessment_paper_release`, all'inizio `day_after`;
`assessment_paper_class_teachers_read`, all'inizio no), nel blocco «Prove delle verifiche» dei
Parametri. Il `.json` è riconosciuto dal nome e dal contenuto (testo UTF-8 che è un oggetto JSON)
ed è ammesso solo per la prova, non per gli altri atti. Le regole stanno in
`packages/domain/src/assessment-papers.ts`; il compositore (`tools/verifiche`) resta a sé.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — PRV-1: la prova del compositore allegata alla verifica in agenda (`ownerKind=assessment`, anche `.json`), riservata a docente e presidenza fino a `POST /assessments/:id/release-papers`; da quando e chi la legge prima lo sceglie la scuola (`/school/assessment-paper-settings`, blocco in Parametri); finestra «Prova» nell'agenda della classe, «Prove delle verifiche» nell'agenda della famiglia. Test: dominio 500 verdi; e2e API, db e Playwright scritti, da far girare con il database. Migrazione da generare (schema + grant qui sopra).
```

## `docs/gaps.md`

PRV-1 si chiude (la scheda dice «Fatto il 8/11»).

## Da verificare / aperto

- **Da verificare**: «dopo la data» del testo della scheda è letto come «dal giorno dopo la
  verifica» (default `day_after`); la scuola può scegliere il giorno stesso o mai. Se il collegio
  vuole altro (per esempio dopo la correzione), serve un'altra scelta.
- **Da verificare**: la segreteria (`register.admin` senza `presidenza`) non vede la prova. Se una
  scuola vuole che la veda, è un'altra opzione del gruppo.
- **Da verificare**: il rilascio non si annulla (atto); se serve «nascondere di nuovo», è un'azione
  nuova con motivo, non una modifica della colonna.
- Il rilascio non manda notifiche a famiglie e studenti: si potrebbe aggiungere un tipo di
  notifica (`NOTIFICATION_KINDS`, in fondo).
- Un docente di sostegno vede la prova prima solo se la scuola sceglie «anche gli altri docenti
  della classe»: non c'è ancora un modo di dare la prova a un solo collega.
- L'agenda della famiglia elenca le prove mostrate degli ultimi 60 giorni (costante della web,
  non una regola).
