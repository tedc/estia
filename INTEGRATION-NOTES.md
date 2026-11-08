# PERS-14 — Ore eccedenti e attività aggiuntive: note per l'integrazione

Ramo card/pers-14. Nessuna tabella nuova: due colonne su `schools` (la regola della scuola).
Nessun file in `packages/db/drizzle/`: le migrazioni le genera l'integratore.

## SQL da generare (due migrazioni, nel numero libero dopo l'ultima di `main`)

Schema (`drizzle-kit generate` dallo schema TS di `packages/db/src/schema/schools.ts`; deve
uscire così, da rivedere):

```sql
ALTER TABLE "schools" ADD COLUMN "extra_hours_support_kinds" text[] DEFAULT '{recovery_course,help_desk}' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "extra_hours_substitution_unit" text DEFAULT 'lesson' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_extra_hours_substitution_unit_check" CHECK ("schools"."extra_hours_substitution_unit" in ('lesson', 'minutes'));
```

Permessi (migrazione scritta a mano, `_rls`, come `0183_online_meetings_rls.sql`):

```sql
-- PERS-14: what the register counts as extra hours of the teachers, changed by the presidenza
-- (audited). The extra hours are read from the acts (substitutions, signatures, hour bank,
-- support sessions): nothing new is written.
GRANT UPDATE (extra_hours_support_kinds, extra_hours_substitution_unit) ON schools TO registro_app;
```

Nessuna tabella nuova con `school_id`, quindi niente `registro_enable_tenant_rls` né nuovi test in
`packages/db/src/rls.test.ts`: il riepilogo legge tabelle che hanno già la RLS (`substitutions`,
`lesson_signatures`, `lessons`, `hour_bank_entries`, `support_courses`, `support_sessions`, `users`).
`SELECT` su queste è già concesso a `registro_app`.

## Cosa è entrato

- `packages/domain/src/extra-hours.ts`: `extraHoursByMonth(items, rules)` e `extraMinutesOf`,
  la regola della scuola come parametro (`ExtraHoursRules`, `DEFAULT_EXTRA_HOURS_RULES`);
  `EXTRA_HOURS_SUBSTITUTION_UNITS`, `monthsBetween`, `lastDayOfMonth`. Test in
  `extra-hours.test.ts`.
- `packages/contracts`: `ExtraHoursSettingsSchema` (school-settings), `ExtraHoursQuerySchema`,
  `ExtraHoursRowSchema`, `ExtraHoursReportSchema`, `MonthSchema` (`packages/contracts/src/extra-hours.ts`).
- API: gruppo `EXTRA_HOURS` in `criteria.ts` con `GET`/`POST /school/extra-hours-settings`;
  `apps/api/src/staff-records/extra-hours.{service,controller}.ts` con `GET staff-extra-hours` e
  `GET staff-extra-hours/csv`, registrati in `app.module.ts`. E2e in
  `apps/api/src/staff-records/extra-hours.e2e.test.ts` e una riga in `apps/api/src/school-settings/criteria.e2e.test.ts`
  (vanno lanciati con il database di test, dopo la migrazione).
- Web: `/segreteria/personale/ore-eccedenti` (tabella per docente e mese, filtri per mesi e
  persona, «Esporta CSV», blocco «Regola della scuola» che salva la presidenza); voce «Ore
  eccedenti» nella barra per chi ha `staff.admin`.
- Documenti: `docs/api.md` (riga «Ore eccedenti»), `docs/data-model.md` (`schools`).

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Ore eccedenti: il registro le somma dagli atti, con la regola della scuola (PERS-14)

Le ore eccedenti e le attività aggiuntive non si ribattono: `GET staff-extra-hours` le somma per
docente e mese dagli atti che il registro ha già. Una supplenza conta se il supplente l'ha firmata
(firma e lezione non annullate), se non è annullata, se non ha recuperato minuti della banca delle
ore (una voce `recovered` in vigore) e se non è un'anticipazione (il docente fa prima una sua ora,
non un'ora in più). Gli incontri dei corsi contano se il corso e l'incontro non sono annullati e se
il tipo di corso è tra quelli scelti dalla scuola. Cosa conta è una scelta della scuola
(`schools.extra_hours_support_kinds`, all'inizio corsi di recupero e sportelli, e
`schools.extra_hours_substitution_unit`, all'inizio un'ora per supplenza; in alternativa i minuti
della lezione firmata), cambiata dalla presidenza in «Ore eccedenti». Il riepilogo si calcola a
ogni lettura: una regola cambiata vale anche per i mesi passati, e la risposta dice con quale regola
è stato contato. Niente tabella nuova: la liquidazione resta nei rendiconti delle nomine (COMP-3/4).
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — PERS-14: ore eccedenti e attività aggiuntive per docente e mese dagli atti
  (supplenze firmate non a recupero né anticipazioni, incontri di corsi e sportelli; annullati
  esclusi), `GET staff-extra-hours` e `/csv`, regola della scuola `POST /school/extra-hours-settings`
  (tipi di corso, ora o minuti), schermata `/segreteria/personale/ore-eccedenti`. Due colonne su
  `schools` (migrazione dell'integratore). Aperto: COMP-4 può usare lo stesso conteggio.
```

## `docs/gaps.md`

Segnare PERS-14 come chiusa (la scheda dice «Fatto il 8/11»).

## Da verificare

- **Da verificare** con un DS o il DSGA: le ore eccedenti di supplenza si pagano a unità oraria
  (un'ora per supplenza, scelta iniziale) o a minuti quando l'ora è ridotta (50 minuti)? Per
  questo è una scelta della scuola (`substitutionUnit`).
- **Da verificare**: se i corsi di potenziamento si pagano a ore come attività aggiuntive o con
  la loro nomina; all'inizio non contano (`supportKinds` senza `enrichment`).
- Una supplenza che ha recuperato solo una parte dei minuti dovuti (voce `recovered` minore
  dell'ora) oggi non conta per niente: la voce della banca delle ore la copre tutta. Se una scuola
  volesse contare il resto, servirebbe una scelta in più.
- Le anticipazioni (SUB-6) non contano mai: non sono ore in più. Se una scuola le pagasse, sarebbe
  una scelta in più.
- Il docente vede le sue ore dall'API (`GET staff-extra-hours` senza `userId`), ma nella web non
  c'è ancora una vista per lui (per esempio in `/personale`): piccola scheda facile se serve.
- COMP-4 (rendiconto precompilato) può riusare `extraHoursByMonth` per le ore di supplenza.
