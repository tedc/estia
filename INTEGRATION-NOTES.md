# SUB-8 — note per l'integrazione

Branch card/sub-8. Scheda `docs/tasks/SUB-8.md` (copiata nel branch): va indicizzata in `docs/gaps.md`
(Personale › Supplenze dell'ultimo minuto, livello difficile, segnata fatta).

## Migrazione da generare (una sola colonna, additiva)

Schema Drizzle già aggiornato in `packages/db/src/schema/schools.ts` (`coverAnticipationSignature`).
Generare con `pnpm --filter @registro/db db:generate` e controllare che l'SQL sia questo:

```sql
-- 0NNN_cover_anticipation_signature.sql
ALTER TABLE "schools" ADD COLUMN "cover_anticipation_signature" text DEFAULT 'own_subject' NOT NULL;
```

Poi la migrazione dei permessi (scritta a mano, come `0166_cover_class_changes_rls.sql`):

```sql
-- 0NNN_cover_anticipation_signature_rls.sql
-- How who anticipates signs the hour (SUB-8), changed by the presidenza.
GRANT UPDATE (cover_anticipation_signature) ON schools TO registro_app;
```

Nessuna tabella nuova, quindi niente `registro_enable_tenant_rls` né test in `rls.test.ts`.
`class_events.notice_id` ha già `GRANT UPDATE` (0166): basta per l'avviso da `POST class-events`.
La colonna è `text` (come `publish_people_rule`), non un enum: un valore sconosciuto si legge come
`own_subject` (`knownAnticipationSignature` del dominio).

## Voce per docs/decisions.md

```markdown
### 2026-11-08 — Supplenze: annullamento avvisato, avviso dalle annotazioni, firma dell'anticipo (SUB-8)

- Quando si annulla l'**ultima** entrata posticipata (o uscita anticipata) del giorno di una classe e
  le famiglie erano state avvisate, ricevono un nuovo avviso con presa visione che dice che è annullata
  e la classe segue l'orario (`classChangeCancelledNotice`: classe e giorno, mai il docente né il
  motivo). Se ne restano altre, come in SUB-6, ricevono l'avviso con l'ora che vale, ora calcolata
  sull'orario della classe (`classChangeHour`). Vale anche per l'uscita di un anticipo annullato.
  Segue la stessa scelta `notifyFamilies`: se la scuola non avvisa, nessun avviso.
- Un `late_entry`/`early_exit` scritto da `POST class-events` (elenco delle annotazioni) manda lo
  stesso avviso del cruscotto, con la stessa scelta della scuola; l'ora d'entrata o d'uscita è
  calcolata dalle ore indicate e dall'orario della classe.
- Chi anticipa firma, nell'ora anticipata, la **propria materia** nel proprio ruolo (valore iniziale
  `own_subject`): fa la sua lezione un'ora prima. Se la scuola preferisce, firma **come supplente**
  (`substitute`: ruolo `substitute` con la supplenza collegata, materia dell'assente o propria). È una
  scelta della scuola in `GET/POST school/cover-options-settings` (`anticipationSignature`, colonna
  `schools.cover_anticipation_signature`); il campo è facoltativo nella richiesta così i client
  scritti prima non lo cancellano. Il cruscotto «Oggi» del docente propone l'ora con la materia giusta.
```

## Riga per docs/devlog.md

```markdown
- 8/11 — SUB-8: avviso alle famiglie quando l'ultima entrata o uscita della classe si annulla, avviso
  anche da `POST class-events`, chi anticipa firma la propria materia o come supplente (scelta della
  scuola `anticipationSignature`, colonna `schools.cover_anticipation_signature`, migrazione da
  generare); test del dominio (`classChangeHour`, `classChangeCancelledNotice`, `anticipationSigning`),
  e2e API `sub-8.e2e.test.ts` (saltato senza database), e2e webapp in `admin.e2e.ts`.
```

## Da verificare / resta aperto

- **Da verificare** (e2e non eseguiti qui, senza database): `apps/api/src/cover/sub-8.e2e.test.ts`,
  `apps/api/src/cover/sub-6.e2e.test.ts` (il GET delle scelte ora ha anche `anticipationSignature`) e
  il test della webapp «supplenze: un'ora senza supplente e le scelte delle ore senza supplente
  (SUB-8)» in `apps/web/e2e/admin.e2e.ts`. Quest'ultimo si appoggia alle ore lasciate scoperte dal
  test «sportello» (ferie del docente il giorno di scuola dopo) e conferma il primo pulsante del gruppo
  «Senza supplente» (anticipo, entrata o uscita): se nella scuola di prova quel giorno non ce n'è
  nessuno, va adattato.
- **Da verificare** con un DS: se in modalità `own_subject` chi anticipa debba poter firmare anche
  la materia dell'assente (oggi no: motivo `anticipation_own_subject`); si cambia scegliendo
  `substitute`.
- Il valore `basis` di `GET me/today` per l'ora anticipata resta `substitution` (non si è aggiunto un
  valore enumerato); la materia è quella propria se la scuola sceglie `own_subject`.
- Restano all'umano, come da scheda: permessi firmati per un'uscita anticipata decisa la mattina, e
  se le presenze dei singoli studenti devono mostrare l'entrata o l'uscita della classe.
