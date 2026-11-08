# Note di integrazione: ORA-5 (desiderata dei docenti dal registro)

Ramo card/ora-5. Nessuna migrazione generata (vincolo del compito): lo schema Drizzle è
cambiato solo in `packages/db/src/schema/timetable-planning.ts`.

## SQL da generare (prossimi numeri liberi: 0182 e 0183)

Tre colonne nuove in `timetable_settings`, con il comportamento di oggi come valore iniziale
(nessuna scadenza, tutti e tre i tipi, giorno libero scelto anche fra un giorno solo):

```sql
-- 0182_timetable_wish_rules.sql
ALTER TABLE "timetable_settings" ADD COLUMN "wishes_deadline" date;--> statement-breakpoint
ALTER TABLE "timetable_settings" ADD COLUMN "wish_kinds" text[] DEFAULT '{free_day,start_from,end_by}' NOT NULL;--> statement-breakpoint
ALTER TABLE "timetable_settings" ADD COLUMN "wishes_min_free_days" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "timetable_settings" ADD CONSTRAINT "timetable_settings_wishes_check" CHECK ("timetable_settings"."wishes_min_free_days" between 1 and 6
        and "timetable_settings"."wish_kinds" <@ '{free_day,start_from,end_by}'::text[]);
```

```sql
-- 0183_timetable_wish_rules_grants.sql
-- The school's rules for the teachers' wishes (0182): changed in place with the week of the
-- generator (every change is in audit_log). The table already has RLS (0135); the teachers write
-- their own wishes through the columns already granted (free_day_among, start_from, end_by,
-- wishes_sent_at, updated_by, updated_at).
GRANT UPDATE (wishes_deadline, wish_kinds, wishes_min_free_days) ON timetable_settings TO registro_app;
```

Nessuna tabella nuova: `timetable_settings` e `teacher_timetable_terms` hanno già `school_id`, RLS
(`registro_enable_tenant_rls`, 0135) e `GRANT SELECT, INSERT`. Il testo del `CHECK` generato da
drizzle-kit può differire negli spazi: va bene quello che genera, purché sia lo stesso vincolo.

Test da far girare con il database: `packages/db/src/timetable-planning.test.ts` (nuovo caso
«keeps the school’s rules for the wishes»), `apps/api/src/timetable-planning/ora-5.e2e.test.ts`,
e2e web `apps/web/e2e/teacher.e2e.ts` («desiderata per l’orario», con `expectAccessible`).

## Voce per `docs/decisions.md`

```md
### 2026-11-08: i desiderata li scrive il docente, con le regole della scuola (ORA-5)

Il docente scrive i propri desiderata (giorno libero fra alcuni giorni, ingresso da un'ora, uscita
entro un'ora) da `/personale/desiderata`, nella stessa riga di `teacher_timetable_terms` che la
segreteria già usava: il docente tocca solo i desiderata, le ore in cui non c'è e il massimo al
giorno restano della segreteria. Sono scelte della scuola, in `timetable_settings` con la settimana
del generatore e cambiate dalla presidenza nella stessa schermata: se li accoglie (c'era già),
l'ultimo giorno per scriverli (compreso, ora italiana; vuoto = nessuna scadenza), i tipi accolti
(predefiniti tutti e tre) e fra almeno quanti giorni si sceglie il giorno libero (predefinito 1,
come prima). Un tipo tolto dopo che i docenti lo hanno scritto non entra più nelle bozze nuove
(`prepareSolverInput` lo lascia fuori). Dopo la scadenza il docente non scrive più: la segreteria
può ancora correggere per lui. L'esito si calcola sulla bozza (`wishOutcomes`, dominio): accolto o
no, e il motivo: «non c'è posto» quando le ore del docente non entrano nella settimana con quel
desiderata (capienza contata con le ore in cui non c'è e il massimo al giorno), altrimenti i giorni
o le ore che le classi hanno occupato; «generata senza i desiderata» se la scuola non li accoglieva
quando la bozza è stata chiesta. Il docente vede l'esito sull'ultima bozza pubblicata dell'anno; la
presidenza vede in ogni bozza quanti desiderata accoglie su quanti e l'esito per docente.
```

## Riga per `docs/devlog.md`

```md
- 8/11 ORA-5: desiderata dei docenti dal registro. Il docente li scrive da `/personale/desiderata` (`GET`/`POST timetable-generator/my-wishes`) se la scuola li accoglie ed entro la sua scadenza; regole della scuola in `timetable_settings` (`wishes_deadline`, `wish_kinds`, `wishes_min_free_days`) nella «Settimana» del generatore; esito per desiderata con il motivo (`packages/domain/src/timetable-wishes.ts`) sull'orario pubblicato e in ogni bozza, con «accolti N su M» nell'elenco delle bozze. Test: dominio 11 nuovi + 1 in `timetable-drafts`, db 1, e2e API 6, e2e web 1. Migrazioni 0182-0183 da generare.
```

## Da verificare

- **Ora della scadenza**: si scrive fino alla fine del giorno indicato, ora italiana
  (`todayInItaly`). Se una scuola vuole un'ora precisa (per esempio le 13:00), serve una colonna
  `timestamptz` al posto della data.
- **Quanti desiderata per docente**: oggi uno per tipo (un giorno libero fra alcuni, un'ora di
  ingresso, un'ora di uscita), come il motore. Alcune scuole accolgono «al massimo due fra i
  tre», o un ordine di priorità fra i desiderata: sarebbe un parametro in più e un peso diverso
  nel motore.
- **Precedenza fra docenti** (per esempio legge 104, genitori di figli piccoli, docenti su più
  scuole): il motore pesa tutti i desiderata allo stesso modo. Una priorità per categoria sarebbe
  una scelta della scuola (pesi per categoria) e va decisa con l'umano.
- **Motivo «le regole delle classi non hanno lasciato posto»**: è descrittivo (le ore fuori dal
  desiderata), non una prova che fosse impossibile. Un motivo più preciso (quale regola rigida lo
  impedisce) richiederebbe di rigenerare con il desiderata rigido.

## Aperto

- La card si chiude in `docs/gaps.md` e in `memory/current-task.md` (lasciati all'integratore).
- Nessuna notifica al docente quando si apre o si chiude la finestra dei desiderata, o quando
  l'orario è pubblicato: potrebbe usare le notifiche dello sportello (PERS-1).
