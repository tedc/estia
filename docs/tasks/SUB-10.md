# SUB-10 — Uscita anticipata della classe: senza visto il minorenne non esce

- Priorità: P1
- Area: Personale › Supplenze dell'ultimo minuto; Registro di classe
- Livello: difficile
- Chi: —
- Fatto il 24/11 (ramo card/sub-10): regola nel dominio, parametro della scuola, `GET
  classes/:id/early-exit-clearance`, «Visto sul diario», uscita del singolo rifiutata o avvisata,
  blocco nel registro della classe e nell'appello (migrazioni 0315-0316).
- File: `packages/domain/src/exit-clearance.ts`, `apps/api/src/class-events/exit-clearance.ts`,
  `apps/api/src/class-events/class-events.service.ts`, `apps/api/src/register/register.service.ts`,
  `apps/api/src/school-settings/criteria.ts` (`CLASS_EXIT_CLEARANCE`),
  `apps/web/src/components/register/class-exit-clearance.tsx`,
  `apps/web/src/app/(app)/segreteria/parametri/class-exit-clearance-block.tsx`
- Esempio: SUB-8 (`docs/tasks/SUB-8.md`), il visto su carta di HYB-3 (`communication_paper_reads`)
- Controllo: `apps/api/src/class-events/sub-10.e2e.test.ts`, `packages/db/src/class-exit-paper-vistos.test.ts`,
  poi `pnpm check`

Il caso vero della scuola (regola dell'umano, 24/11): manca un docente; invece del supplente la
presidenza fa uscire prima la classe (o entrare dopo) dal cruscotto delle supplenze. Alle famiglie
della classe arriva l'avviso con la presa visione (SUB-6). **Un minorenne esce prima solo se un
genitore ha preso visione di quell'avviso**, nel registro o su carta (diario, libretto). Senza visto
il minorenne non esce: resta a scuola, vigilato. Il maggiorenne esce. Prima nessuno, oltre a chi ha
scritto l'avviso, vedeva le prese visione, e il docente dell'ultima ora non sapeva chi poteva uscire.

Fatto quando:

1. **Regola nel dominio**: `exitClearance()` dice `may_leave` (maggiorenne, visto nel registro, visto
   sul diario, uscita già chiesta dalla famiglia per quell'ora o prima, visto non chiesto dalla scuola)
   o `must_stay` (manca il visto). Un genitore escluso (`guardianMay`) non conta. Il visto nel registro
   resta valido qualunque canale scelga poi la scuola; quello sul diario conta dove la scuola usa la carta.
2. **Parametro della scuola** (`GET/POST school/class-exit-clearance-settings`, blocco «Uscite
   anticipate della classe» in `/segreteria/parametri`): visto chiesto ai minorenni (all'inizio sì),
   dove si prende (registro, diario o tutti e due, all'inizio tutti e due), uscita del minorenne senza
   visto rifiutata (all'inizio) o registrata con un avviso. L'entrata posticipata non cambia.
3. **API**: `GET classes/:id/early-exit-clearance?date=` per chi tiene il registro della classe quel
   giorno (docenti della classe, supplente o chi ha un'ora lì, presidenza, segreteria): ogni iscritto
   con la sua uscita e come (genitore e ora nel registro, chi ha registrato il diario e quando); solo
   l'uscita, mai le prese visione di altri avvisi. `POST class-events/:id/paper-vistos` e
   `POST class-events/:id/paper-vistos/:studentId/cancel` (atto su carta: autore e data, si annulla con
   motivo, non si cancella, `audit_log`). Codici stabili: `already_marked`, `paper_not_used`,
   `visto_not_needed`, `student_not_in_class`, `class_change_superseded`, `paper_visto_not_found`.
4. **Webapp**: nel registro della classe, il giorno di un'uscita anticipata, il blocco «Uscita
   anticipata alle HH:MM» con «Restano a scuola (M): manca il visto», «Possono uscire (N)» e «Non sono
   a scuola» (assenti, già usciti: mai contati in M), il motivo in parole, «Visto sul diario» e
   «Annulla»; nell'appello «Esce con la classe» o «Resta a scuola: manca il visto» (testo, non solo
   colore).
5. **Uscita del singolo**: un'uscita anticipata di un minorenne della classe senza visto, all'ora della
   classe o dopo, è rifiutata con `exit_clearance_missing` (o registrata con `warning`, se la scuola
   avvisa); prima dell'ora della classe è un'uscita normale; con il genitore, un delegato, una
   richiesta o un permesso della famiglia passa.

Restano aperti (schede da aprire se servono): il foglio stampabile per i collaboratori scolastici con
chi resta (facoltativo nella richiesta); le prese visione di una circolare segnate «sul foglio» (HYB-3)
non contano come visto: il visto sul diario è un atto a sé, del docente.
