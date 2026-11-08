# CONF-10: note per l'integrazione

Ramo «card/conf-10». Modello del verbale di scrutinio ed etichette degli esiti, per scuola.

## Migrazione necessaria

Due colonne nuove di `schools` (schema in `packages/db/src/schema/schools.ts`), entrambe
**nullable senza default**: vuoto = la proposta del registro (`DEFAULT_MINUTES_TEMPLATE`,
`DEFAULT_MINUTES_LABELS` in `packages/domain/src/outcomes.ts`), come le scadenze di PEI e PDP.
Nessuna tabella nuova, quindi nessuna RLS nuova: `schools` ha già la sua policy e
`GRANT SELECT ON schools` a livello di tabella (`0001_rls.sql`).

Generare con `pnpm --filter @registro/db db:generate` (deve uscire l'equivalente di) e aggiungere a
mano il grant, per esempio `0143_scrutiny_minutes_model.sql`:

```sql
ALTER TABLE "schools" ADD COLUMN "scrutiny_minutes_template" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "scrutiny_minutes_labels" jsonb;--> statement-breakpoint
-- The presidenza sets them (POST /school/scrutiny-minutes-settings, CONF-10).
GRANT UPDATE (scrutiny_minutes_template, scrutiny_minutes_labels) ON schools TO registro_app;
```

Se un altro ramo ha già preso il numero 0143, rinumerare.

## Test da lanciare con il database

- `packages/db/src/scrutiny-minutes-model.test.ts`: colonne vuote all'inizio, la scuola le cambia,
  un'altra scuola no.
- `apps/api/src/scrutiny/conf-10.e2e.test.ts`: lettura con `defaults`, scrittura solo della
  presidenza, `unknown_placeholder` e `students_required` (400), la bozza del verbale segue il
  modello scelto.
- `apps/web/e2e/admin.e2e.ts` › «parametri: la presidenza cambia il modello del verbale dello
  scrutinio» (Playwright, con la webapp avviata).
- Gli e2e già esistenti sul verbale (`outcomes.e2e.test.ts`) devono restare verdi: senza scelta il
  testo è identico a prima.

## Voce per `docs/decisions.md` (2026-11-08)

```markdown
### 2026-11-08 — Il verbale dello scrutinio è un documento della scuola (CONF-10)

Gli esiti dello scrutinio sono di legge e restano valori enumerati fissi (`FINAL_OUTCOMES`); la
formulazione del verbale invece è della scuola. Ogni scuola ha un modello con segnaposto
(`{className}`, `{schoolYear}`, `{periodName}`, `{date}`, `{students}`) e le parole di ogni esito,
di «da deliberare» e di «carenze» (`schools.scrutiny_minutes_template`,
`schools.scrutiny_minutes_labels`); la presidenza li cambia in «Parametri della scuola», ogni
modifica va in `audit_log` (`school.scrutiny_minutes_settings`). Colonne vuote = la proposta del
registro, che è il testo di prima: chi non sceglie segue i miglioramenti futuri della proposta.
Un segnaposto sconosciuto è rifiutato (resterebbe nel testo) e `{students}` è obbligatorio
(il verbale di uno scrutinio è prima di tutto i suoi esiti). I segnaposto si riempiono in un solo
passaggio: un nome con le graffe resta com'è. Un'etichetta che il registro aggiungerà in futuro e
la scuola non ha scelto prende la proposta del registro. La bozza resta una bozza: il consiglio la
corregge e la approva come prima.
```

## Riga per `docs/devlog.md`

```markdown
- 2026-11-08 — CONF-10: il modello del verbale di scrutinio e le parole degli esiti sono della
  scuola (`schools.scrutiny_minutes_template`/`_labels`, `GET/POST school/scrutiny-minutes-settings`,
  blocco in `/segreteria/parametri`); `scrutinyMinutesDraft(facts, template, labels)`; 3 test di
  dominio, 1 e2e API, 1 test db, 1 e2e web. Migrazione 0143 da generare.
```

## `docs/gaps.md`

Segnare CONF-10 come fatta (la scheda `docs/tasks/CONF-10.md` è già aggiornata).

## Aperto

- `CriteriaGroup` ha ora un `check?` facoltativo (regola di dominio oltre lo schema zod), chiamato
  da `SchoolSettingsService.updateCriteria` prima della scrittura: utile anche alle altre schede CONF.
- La data `{date}` resta in formato ISO (`AAAA-MM-GG`) come prima; un formato all'italiana sarebbe
  un cambiamento della proposta, non fatto qui.
- Il modello vale per tutti gli scrutini (intermedi e finali): un modello per tipo di scrutinio,
  se una scuola lo chiede, è una scheda a parte.
