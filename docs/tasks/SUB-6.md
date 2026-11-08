# SUB-6 — Anticipi, entrate posticipate e uscite anticipate nel cruscotto delle supplenze

- Priorità: P2
- Area: Personale › Supplenze dell'ultimo minuto
- Livello: difficile
- Chi: —
- Fatto il 8/11: anticipi, entrate posticipate e uscite anticipate nel cruscotto (`POST cover/anticipate`,
  `POST cover/resolve`), avviso a famiglie e studenti con presa visione, foglio firme con l'elenco per la
  portineria; la scuola sceglie in `GET/POST school/cover-options-settings` (migrazioni 0165-0166).
- File: `dashboard` in `apps/api/src/cover/cover.service.ts`, `packages/domain/src/cover.ts`, il foglio firme `apps/web/src/app/(app)/segreteria/supplenze/signature-sheet.ts`
- Esempio: le ore liberate dalle classi fuori (`freed`) e le uscite della classe (`class-events`)
- Controllo: test del dominio e `apps/api/src/cover/sub-4.e2e.test.ts` come modello, poi `pnpm check`
- Fatto quando, dalle regole di `teachers-table` del 30/10 e del 3/11:
  - **anticipo**: serve solo a far uscire prima la classe. Lo fa chi ha l'**ultima ora di lezione**
    della classe quel giorno ed è libero adesso (cella vuota, potenziamento, disposizione): fa ora
    quell'ora e la classe esce un'ora prima; dopo un anticipo l'ultima ora cambia e il cruscotto
    propone chi ha la nuova. Nel cruscotto gli anticipi stanno in un gruppo a parte sotto i
    disponibili e non contano per «contesa» e «nessuno disponibile»;
  - **entrata posticipata** (è la prima ora della classe, o le ore prima sono già posticipate) e
    **uscita anticipata** (è l'ultima ora): l'ora si risolve senza supplente. Da noi diventano
    entrate e uscite della classe (`class_events`); chi era in compresenza in quell'ora diventa
    libero, chi ha anticipato non si propone nell'ora lasciata;
  - nel **foglio firme** la colonna del sostituto dice anche «anticipo», «entrata posticipata»,
    «uscita anticipata», e sotto c'è l'elenco delle classi che entrano dopo o escono prima con
    l'ora, per la portineria.

Deciso dall'umano il 7/11: l'avviso alle famiglie di un'entrata posticipata o di un'uscita
anticipata decisa la mattina stessa passa **tramite il registro elettronico**: notifica alla famiglia
(e allo studente) appena la presidenza conferma, con la presa visione nel registro come per le
comunicazioni. Resta da sentire un DS solo se servono i permessi della classe già firmati.

## Resta aperto (8/11)

- Permessi già firmati: sentire un DS se per un'uscita anticipata decisa la mattina servono le
  autorizzazioni firmate dalle famiglie (oggi basta l'avviso con presa visione).
- Presenze degli studenti: l'entrata posticipata e l'uscita anticipata della classe non creano
  ritardi o uscite dei singoli studenti; da decidere se le presenze del giorno devono mostrarle.
- Avviso di annullamento: quando l'ultima entrata o uscita del giorno si annulla, l'avviso si ritira
  ma le famiglie non ricevono una notifica che lo dice.
- Lezione dell'anticipo: chi anticipa firma l'ora come supplente; non c'è un modo per firmare la
  propria materia nell'ora anticipata.
- `late_entry`/`early_exit` scritti da `POST class-events` non mandano l'avviso alle famiglie.
- Nessun e2e della webapp per «Senza supplente» e «Ore senza supplente».
