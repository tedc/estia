# Note di integrazione — COMP-4 (rendiconto precompilato)

Ramo card/comp-4. Nessuna migrazione generata qui: lo schema Drizzle è cambiato, la migrazione va
generata (`pnpm --filter @registro/db db:generate`) e rivista dall'integratore.

## SQL atteso

Due colonne nuove, nessuna tabella nuova.

```sql
-- 01xx_report_suggestions.sql
ALTER TABLE "compensation_lines" ADD COLUMN "report_sources" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "report_hour_rounding" text DEFAULT 'down' NOT NULL;--> statement-breakpoint
ALTER TABLE "compensation_lines" ADD CONSTRAINT "compensation_lines_report_sources_check" CHECK ("compensation_lines"."report_sources" <@ '{recovery_course,help_desk,enrichment,pcto_tutoring,cover_extra_hours}'::text[]);--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_report_hour_rounding_check" CHECK ("schools"."report_hour_rounding" in ('down', 'nearest', 'up'));
```

```sql
-- 01xx_report_suggestions_rls.sql
-- What a line pays from the register is a setting of the line, changed in place (audit_log keeps
-- before and after); the rounding of proposed reports is a column of schools. No new table: RLS
-- of compensation_lines and schools stays as it is. SELECT and INSERT on compensation_lines are
-- already granted (0126).
GRANT UPDATE (report_sources) ON compensation_lines TO registro_app;--> statement-breakpoint
GRANT UPDATE (report_hour_rounding) ON schools TO registro_app;
```

Per le righe esistenti: `report_sources` vuoto (il registro non propone nulla finché la scuola non
sceglie), `report_hour_rounding = 'down'`. Nessun cambiamento di comportamento.

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Il rendiconto proposto dal registro: fonti per voce, arrotondamento della scuola (COMP-4)

Come collegare una nomina alle attività che il registro conosce: **per voce della contrattazione**,
non per nomina né per classe. Ogni voce (`compensation_lines.report_sources`) dice che cosa del
registro paga: incontri dei corsi di recupero, degli sportelli, dei corsi di potenziamento, attività
PCTO registrate da tutor, ore eccedenti di supplenza; vuoto all'inizio, lo sceglie la scuola
(DSGA e DS, «Ore dal registro» nel MOF) come ha deciso la contrattazione. La proposta conta ciò che
la persona nominata ha fatto dall'inizio della nomina alla fine (o a oggi) e diventa ore intere con
l'arrotondamento che la scuola sceglie (`schools.report_hour_rounding`: per difetto all'inizio, mai
un'ora non svolta; all'ora più vicina; per eccesso). Regole nel dominio
(`packages/domain/src/report-suggestions.ts`), nessuna nella web. Un'ora di supplenza è eccedente
se non è fra le ore a disposizione del docente in quel giorno e non restituisce ore della banca;
conta un'ora intera. Un'attività PCTO registrata per più studenti conta una volta, con le ore più
lunghe. È solo una proposta: la persona la corregge, il DS verifica come prima.
```

## Riga per `docs/devlog.md`

```md
- 8/11 COMP-4: rendiconto precompilato. `GET appointments/:id/suggested-report` (ore e date da corsi
  e sportelli, PCTO da tutor, ore eccedenti), fonti scelte voce per voce
  (`POST compensation/lines/:id/report-sources`) e arrotondamento della scuola
  (`/school/compensation-report-settings`); «Rendiconta» parte compilato, MOF con «Ore dal registro»
  e il blocco dell'arrotondamento. Test: dominio 8, e2e API 4, db 2, web 1 (e2e e db da eseguire
  con il database). Migrazione da generare (2 colonne, 2 grant).
```

## Da verificare

- **Con un DS e un DSGA**: quali attività si pagano davvero a ore dal fondo e da quale voce. Il
  registro non decide nulla: ogni voce parte senza fonti.
- **Ore del tutor PCTO**: il registro conosce le ore dell'attività dello studente, non quelle del
  tutor. Oggi la proposta usa le ore dell'attività (una volta per attività e date, le più lunghe);
  potrebbe servire un parametro (ore fisse per studente seguito, o niente ore e solo le date).
- **Ore eccedenti**: un'ora liberata dalla classe del docente fuori (uscita, gita) non si riconosce
  a posteriori e risulta eccedente; il docente corregge. Ogni supplenza conta 60 minuti, anche con
  unità orarie più brevi: se la scuola paga i minuti effettivi va aggiunto un parametro.
- **Sovrapposizioni**: due nomine dello stesso docente su voci con la stessa fonte propongono le
  stesse date due volte. Se capita, servirà un legame più stretto (un corso preciso sulla nomina).
- Il CHECK su `report_sources` elenca i valori: aggiungendone uno, la migrazione sostituisce il
  vincolo (i valori si aggiungono in fondo a `REPORT_SOURCES`, mai rinominati).

## Rimasto aperto

- Nessun test e2e Playwright della web: nessuna specifica copre ancora MOF e nomine
  (`apps/web/e2e/`). Il blocco nuovo usa `SelectField` e `Checkbox` di `fields.tsx`.
- La finestra di nuova voce non mostra ancora le fonti (si scelgono subito dopo con «Ore dal
  registro»); l'API accetta già `reportSources` alla creazione.
