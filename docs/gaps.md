# Mancanze

La lista da cui scegliere il lavoro. **P0** blocca la fase corrente, **P1** la prossima,
**P2** può aspettare. Ogni voce aperta è una **scheda**: un compito piccolo, che si fa da solo
in una sessione, senza leggere tutto il repository.

## Come si usa

Ogni scheda ha un id breve (`CAL-2`) e cinque righe:

- **File**: i file da toccare (un nome senza apici inversi è un file nuovo da creare).
- **Esempio**: un modulo o un file che esiste già e fa una cosa simile: copialo nella forma.
- **Controllo**: i comandi da lanciare, sempre chiusi da `pnpm check`. Prima avvia Postgres
  (`docker compose up -d`): senza, i test del database e quelli end-to-end vengono saltati e
  «verde» non vale.
- **Fatto quando**: il criterio verificabile per dire che è finito.
- **Chi**: chi ci lavora. «—» vuol dire libera.

Per prendere un compito (o con il comando `/prendi-compito`):

1. Scegli la prima scheda libera della priorità più alta che puoi fare.
2. Scrivi nella riga «Chi» il tuo nome (o quello dell'agente) e la data: `Chi: Mario, 2026-10-22`.
   Committa subito questa riga, così gli altri non la prendono.
3. Segui File, Esempio e Controllo. Una scheda con una tabella nuova segue `/modulo-api` o
   `/nuova-tabella` (cartella `.opencode/commands/`). Una regola di legge incerta va in
   `docs/decisions.md` con «Da verificare».
4. Quando «Fatto quando» è vero e `pnpm check` è verde: togli la scheda da qui, aggiungi una riga
   alla tabella «Chiuse» in fondo con la data, una riga in `docs/devlog.md`, e committa.

Se una scheda si rivela troppo grande, spezzala in due schede qui prima di cominciare.

## P0

### INF-1 — Repository remoto e prima esecuzione della CI

- File: `.github/workflows/ci.yml`, `docs/releasing.md`
- Esempio: `.github/workflows/ci.yml` (già scritto, mai eseguito)
- Controllo: `pnpm check` in locale, poi la CI su GitHub (il push lo fa l'umano)
- Fatto quando: il repository è su GitHub e la prima esecuzione della CI su `main` è verde
- Chi: — (serve l'umano: account e push)

### INF-2 — Contatti per sicurezza e codice di condotta

- File: `SECURITY.md`, `CODE_OF_CONDUCT.md`
- Esempio: `docs/security.md`
- Controllo: `pnpm docs:check`, poi `pnpm check`
- Fatto quando: i due file hanno un indirizzo vero per le segnalazioni, senza segnaposto
- Chi: — (serve l'umano: l'indirizzo)

### INF-3 — Nome del progetto

- File: ovunque (oggi «Registro», pacchetti `@registro/*`), `publiccode.yml`, `README.md`
- Esempio: —
- Controllo: `pnpm check`, `pnpm build`
- Fatto quando: l'umano ha scelto il nome e nessun file cita più il vecchio (salvo la storia in
  `docs/devlog.md` e `docs/decisions.md`)
- Chi: — (serve l'umano: il nome)

## P1

**Accesso e identità**

### AUTH-1 — Prova completa SPID/CIE con iam-proxy-italia

- File: `docs/auth.md`, `docker/iam-proxy/docker-compose.override.yml`
- Esempio: `docs/auth.md` › Provare SPID in locale
- Controllo: `pnpm --filter @registro/api exec vitest run src/auth`, poi `pnpm check`
- Fatto quando: un accesso SPID con il validatore in docker arriva fino alla sessione, e i passi
  sono scritti in `docs/auth.md`
- Chi: — (serve l'umano: 5-7 GB di disco e una riga in `/etc/hosts` con `sudo`)

### AUTH-2 — SPID/CIE collegato al profilo per codice fiscale

- File: `apps/api/src/auth/accounts.ts`, `apps/api/src/auth/auth.ts`
- Esempio: `apps/api/src/auth/auth.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/auth`, poi `pnpm check`
- Fatto quando: un test prova che un'identità SPID con codice fiscale trova l'utente giusto anche
  con un'email diversa, e che un codice fiscale sconosciuto non crea accessi
- Chi: —

### AUTH-3 — Pulsanti SPID e CIE con la grafica ufficiale

- File: `apps/web/src/app/accedi/page.tsx`, `apps/web/public`
- Esempio: `apps/web/src/app/accedi/page.tsx` (oggi pulsanti testuali)
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi
  `pnpm check`
- Fatto quando: la pagina di accesso mostra i pulsanti delle linee guida AgID, con testo
  alternativo e uso da tastiera
- Chi: —

### AUTH-4 — Adesione SPID e federazione CIE

- File: fuori dal codice; esito in `docs/auth.md`
- Esempio: —
- Controllo: —
- Fatto quando: c'è un accordo con AgID o un aggregatore e la richiesta di federazione CIE, e
  `docs/auth.md` dice quale
- Chi: — (serve l'umano)

### AUTH-5 — Token di sessione nel corpo della risposta di login

- File: `apps/api/src/auth/routes.ts`, `apps/web/src/lib/api.ts`
- Esempio: `apps/api/src/auth/sign-in.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/auth`, poi `pnpm check`
- Fatto quando: decisione in `docs/decisions.md`; se si toglie, un test e2e prova che il browser
  riceve solo il cookie e che i client non browser hanno ancora un modo documentato
- Chi: —

### AUTH-6 — Passaggio di consegne tra dirigenti

- File: `apps/api/src/people/people.controller.ts`, `apps/api/src/people/people.service.ts`,
  `packages/domain/src/permissions.ts`
- Esempio: `apps/api/src/people/grant-roles.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/people`, poi `pnpm check`
- Fatto quando: un test e2e prova che il dirigente uscente (o l'amministrazione della piattaforma
  per una reggenza) passa il ruolo al nuovo dirigente con data, in `audit_log`, senza toccare il
  database a mano
- Chi: —

**Calendario e parametri della scuola**

### CAL-1 — Giorni di lezione aggiuntivi

- File: `packages/domain/src/calendar.ts`, `packages/db/src/schema/calendar.ts`,
  `apps/api/src/calendar/calendar.service.ts`, `packages/contracts/src/calendar.ts`
- Esempio: le chiusure in `apps/api/src/calendar/calendar.service.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/calendar.test.ts`,
  `pnpm --filter @registro/api exec vitest run src/calendar`, poi `pnpm check`
- Fatto quando: un test e2e prova che un sabato di recupero in una scuola dal lunedì al venerdì è
  giorno di lezione nel calendario, nel monte ore e in `GET /me/today`
- Chi: —

### CAL-2 — Lezioni e assenze rifiutate nei giorni di chiusura

- File: `apps/api/src/register/register.service.ts`, `apps/api/src/presence/presence.service.ts`
- Esempio: `apps/api/src/calendar/school-calendar.ts` e l'assenza rifiutata durante un'uscita in
  `apps/api/src/trips/trip-days.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/register src/presence`, poi `pnpm check`
- Fatto quando: un test e2e prova che firmare una lezione o segnare un'assenza in un giorno di
  chiusura della classe dà un errore con codice stabile (nuovo in `apps/api/src/common/api-errors.ts`)
- Chi: —

### CAL-3 — Soglia delle proposte e `max_debt_subjects` dall'API

- File: `apps/api/src/scrutiny/scrutiny.controller.ts`, `apps/api/src/scrutiny/scrutiny.service.ts`,
  `packages/contracts/src/scrutiny.ts`
- Esempio: `POST /school/calendar-settings` in `apps/api/src/calendar/calendar.controller.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/scrutiny`, poi `pnpm check`
- Fatto quando: un test e2e prova che la presidenza cambia `grade_proposal_threshold` e
  `max_debt_subjects`, che un docente riceve 403 e che l'esito dello scrutinio usa il valore nuovo
- Chi: —

### CAL-4 — Soglie di rischio delle statistiche per scuola

- File: `packages/db/src/schema/schools.ts`, `apps/api/src/statistics/statistics.service.ts`,
  `packages/contracts/src/statistics.ts`
- Esempio: `DEFAULT_RISK_THRESHOLDS` in `packages/domain/src/statistics.ts`; endpoint come
  `POST /school/messaging-settings` in `apps/api/src/messages/messages.controller.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/statistics`, poi `pnpm check`
- Fatto quando: colonne nuove con migrazione additiva e un test e2e che prova che con soglie più
  basse uno studente entra nell'elenco del rischio
- Chi: —

### CAL-5 — Giorni di preavviso e studenti per accompagnatore dall'API

- File: `apps/api/src/bodies/bodies.controller.ts`, `apps/api/src/trips/trips.controller.ts`
- Esempio: `apps/api/src/families/families.controller.ts` (`POST /school/guardian-settings`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/bodies src/trips`, poi `pnpm check`
- Fatto quando: un test e2e prova che la presidenza cambia `convocation_notice_days` e
  `students_per_companion` e che convocazioni e approvazioni delle uscite usano i valori nuovi
- Chi: —

### CAL-6 — Scala dei voti dall'API

- File: `apps/api/src/structure/structure.controller.ts`, `packages/contracts/src/structure.ts`
- Esempio: `apps/api/src/calendar/calendar.controller.ts` (`POST /school/calendar-settings`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/register`, poi `pnpm check`
- Fatto quando: un test e2e prova che la presidenza cambia il valore di «+» e «-» e che i voti già
  dati non cambiano
- Chi: —

### CAL-7 — Metodi di accesso della scuola dall'API

- File: `apps/api/src/auth/routes.ts`, `packages/domain/src/sign-in.ts`
- Esempio: `apps/api/src/auth/sign-in.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/auth`, poi `pnpm check`
- Fatto quando: un test e2e prova che la presidenza toglie la password per i docenti e che un
  docente non può più entrare con la password
- Chi: —

### CAL-8 — Soglia della sufficienza per scuola nel cruscotto

- File: `apps/api/src/today/today.service.ts`, `packages/domain/src/today.ts`,
  `packages/db/src/schema/schools.ts`
- Esempio: `max_debt_subjects` in `packages/db/src/schema/schools.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/today`, poi `pnpm check`
- Fatto quando: un test e2e prova che con soglia 5,5 uno studente con media 5,8 non è più a
  rischio in `GET /me/today` (oggi la soglia è fissa a 6)
- Chi: —

**Registro di classe**

### REG-1 — Ora effettiva e autorizzazione obbligatorie per ritardi e uscite

- File: `apps/api/src/register/register.service.ts`, `packages/contracts/src/register.ts`
- Esempio: `apps/api/src/register/attendance-times.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/register`, poi `pnpm check`
- Fatto quando: quando la webapp li invia, un ritardo o un'uscita senza `clockTime` o senza
  autorizzazione è rifiutato, provato in e2e (senza rompere i client che non li mandano: decisione
  in `docs/decisions.md`)
- Chi: —

### REG-2 — Uscita anticipata collegata alla delega usata

- File: `packages/db/src/schema/register.ts`, `apps/api/src/register/register.service.ts`,
  `packages/contracts/src/register.ts`
- Esempio: le deleghe in `apps/api/src/families/families.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/register src/families`, poi `pnpm check`
- Fatto quando: un test e2e prova che un'uscita di un minorenne può indicare la delega usata, che
  una delega di un altro studente o scaduta è rifiutata e che il numero del documento non va in
  `audit_log`
- Chi: —

### REG-3 — Correzione tracciata degli argomenti di lezione

- File: `docs/data-model.md`, `apps/api/src/register/register.service.ts`
- Esempio: `apps/api/src/register/cancellation.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/register`, poi `pnpm check`
- Fatto quando: decisione in `docs/decisions.md` (da valutare con l'uso); se sì, un test e2e prova
  che l'argomento si corregge entro la giornata con la versione precedente conservata
- Chi: —

### REG-4 — Sciopero e assemblea tolgono le ore da firmare

- File: `apps/api/src/today/today.service.ts`, `apps/api/src/class-events/class-events.service.ts`
- Esempio: le ore delle uscite tolte dal cruscotto in `apps/api/src/trips/trip-days.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/today src/class-events`, poi `pnpm check`
- Fatto quando: un test e2e prova che un'assemblea di classe dalla 3ª alla 4ª ora toglie quelle
  ore da `GET /me/today`
- Chi: —

### REG-5 — Gruppi e docente dell'attività alternativa alla religione

- File: `apps/api/src/presence/arrangements.service.ts`, `packages/db/src/schema/presence.ts`
- Esempio: `apps/api/src/presence/arrangements.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/presence`, poi `pnpm check`
- Fatto quando: un test e2e prova che gli studenti con attività alternativa sono in un gruppo con
  il suo docente e compaiono nel suo appello
- Chi: —

### REG-6 — Verifiche: tipi che contano e verifiche per gruppo

- File: `apps/api/src/agenda/agenda.service.ts`, `packages/domain/src/assessments.ts`
- Esempio: `apps/api/src/agenda/agenda.e2e.test.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/assessments.test.ts`,
  `pnpm --filter @registro/api exec vitest run src/agenda`, poi `pnpm check`
- Fatto quando: un test prova che la scuola sceglie quali tipi contano nel limite giornaliero e che
  una verifica di un gruppo (lingue, articolazioni) conta solo per i suoi studenti
- Chi: —

### REG-7 — Supplente che svolge la propria materia

- File: `apps/api/src/substitutions/substitutions.service.ts`, `packages/domain/src/lessons.ts`
- Esempio: `apps/api/src/substitutions/substitutions.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/substitutions`, poi `pnpm check`
- Fatto quando: un test e2e prova che il supplente firma con la propria materia e che la lezione
  conta per quella materia e non per quella del titolare
- Chi: —

### REG-8 — Provvedimenti: Statuto vigente dopo la L. 150/2024

- File: `packages/domain/src/discipline.ts`, `docs/decisions.md`
- Esempio: `packages/domain/src/discipline.test.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/discipline.test.ts`, poi `pnpm check`
- Fatto quando: tipi e limiti confrontati con il testo vigente, con la fonte citata in
  `docs/decisions.md` (togli «Da verificare» solo se confermato da un esperto)
- Chi: —

### REG-9 — Provvedimenti: organo di garanzia e ricorso

- File: `apps/api/src/discipline/discipline.service.ts`, `packages/db/src/schema/discipline.ts`
- Esempio: `apps/api/src/discipline/discipline.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/discipline`, poi `pnpm check`
- Fatto quando: un test e2e prova il ricorso all'organo di garanzia con la decisione registrata una
  volta
- Chi: —

### REG-10 — Provvedimenti: comunicazione alla famiglia ed effetto sulla frequenza

- File: `apps/api/src/discipline/discipline.service.ts`, `apps/api/src/common/notify.ts`
- Esempio: la notifica di una nota in `apps/api/src/register/register.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/discipline`, poi `pnpm check`
- Fatto quando: un test e2e prova che un provvedimento crea la notifica alla famiglia e che i giorni
  di allontanamento compaiono nell'appello senza contare come assenze ingiustificate
- Chi: —

### REG-11 — Ore obbligatorie: soglie per scuola dall'API

- File: `apps/api/src/mandatory-hours/mandatory-hours.controller.ts`, `packages/db/src/schema/schools.ts`
- Esempio: `apps/api/src/calendar/calendar.controller.ts` (`POST /school/calendar-settings`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/mandatory-hours`, poi `pnpm check`
- Fatto quando: un test e2e prova che la presidenza cambia le soglie di Educazione civica e
  orientamento e che il monte ore della classe le usa
- Chi: —

### REG-12 — Orientamento extracurricolare nelle classi I e II

- File: `packages/domain/src/mandatory-hours.ts`, `apps/api/src/mandatory-hours/mandatory-hours.service.ts`
- Esempio: le ore PCTO per studente in `packages/db/src/schema/pcto.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/mandatory-hours`, poi `pnpm check`
- Fatto quando: un test e2e prova che ore di orientamento fuori orario si registrano e contano nel
  monte delle classi I e II
- Chi: —

### REG-13 — Monte minimo PCTO per tipo di istituto

- File: `packages/domain/src/mandatory-hours.ts`, `docs/decisions.md`
- Esempio: `packages/domain/src/mandatory-hours.test.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/mandatory-hours.test.ts`, poi `pnpm check`
- Fatto quando: il monte minimo (licei, tecnici, professionali) è un parametro con default e fonte
  in `docs/decisions.md` («Da verificare» se incerta)
- Chi: —

### REG-14 — Lista di evacuazione per plesso o per scuola

- File: `apps/api/src/safety/safety.service.ts`, `apps/api/src/safety/safety.controller.ts`
- Esempio: `apps/api/src/safety/safety.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/safety`, poi `pnpm check`
- Fatto quando: un test e2e prova la lista di tutto un plesso in un momento, con gli studenti fuori
  classe e in uscita nel posto giusto
- Chi: —

### REG-15 — Segnale delle note sanitarie nella lista di evacuazione

- File: `apps/api/src/safety/safety.service.ts`, `packages/contracts/src/safety.ts`
- Esempio: `apps/api/src/safety/safety.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/safety`, poi `pnpm check`
- Fatto quando: un test e2e prova che la lista dice «c'è una nota sanitaria» senza il contenuto, e
  che il contenuto lo legge solo chi è autorizzato
- Chi: —

### REG-16 — Letture rifiutate di note sanitarie e piani registrate

- File: `apps/api/src/safety/safety.service.ts`, `apps/api/src/student-plans/student-plans.service.ts`
- Esempio: la lettura registrata in `apps/api/src/safety/safety.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/safety src/student-plans`, poi `pnpm check`
- Fatto quando: un test e2e prova che un tentativo di lettura senza permesso di una nota sanitaria,
  di un PEI o di un PDP lascia una riga in `audit_log`
- Chi: —

**Comunicazioni e circolari**

### COM-1 — Paginazione di `GET /me/communications`

- File: `apps/api/src/communications/communications.service.ts`, `packages/contracts/src/communications.ts`
- Esempio: la regola in `docs/rules/api-conventions.md` (`?limit=&cursor=`, `{ items, nextCursor }`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/communications`, poi `pnpm check`
- Fatto quando: un test e2e prova due pagine senza buchi né doppioni
- Chi: —

### COM-2 — Sciopero: servizi garantiti comunicati alle famiglie

- File: `apps/api/src/communications/circulars.service.ts`
- Esempio: il riepilogo delle adesioni in `apps/api/src/communications/circulars.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/communications`, poi `pnpm check`
- Fatto quando: un test e2e prova che dalle adesioni la presidenza pubblica alle famiglie delle
  classi toccate una comunicazione con le ore non garantite
- Chi: —

### COM-3 — Personale ATA assegnato a un plesso

- File: `apps/api/src/communications/audience.ts`, `packages/db/src/schema/staff.ts`
- Esempio: i destinatari per plesso in `apps/api/src/communications/audience.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/communications`, poi `pnpm check`
- Fatto quando: un test e2e prova che una circolare di plesso raggiunge i collaboratori scolastici di
  quel plesso e non quelli di un altro
- Chi: —

### COM-4 — Circolare di plesso letta in classe

- File: `apps/api/src/class-events/class-events.service.ts`
- Esempio: la comunicazione letta in classe in `apps/api/src/class-events/class-events.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/class-events`, poi `pnpm check`
- Fatto quando: un test e2e prova che una circolare di plesso si legge in una classe di quel plesso e
  si rifiuta in una classe di un altro
- Chi: —

### COM-5 — Circolare: firma digitale del PDF e protocollo

- File: `apps/api/src/communications/circulars.service.ts`, `apps/api/src/protocol/register.ts`
- Esempio: il protocollo automatico in `apps/api/src/staff-requests/staff-requests.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/communications`, poi `pnpm check`
- Fatto quando: un test e2e prova che la firma del DS registra la circolare a protocollo in uscita;
  la firma digitale del PDF ha una decisione in `docs/decisions.md`
- Chi: —

**Colloqui e orario**

### MEE-1 — Orari dei colloqui ricorrenti

- File: `apps/api/src/meetings/meetings.service.ts`, `packages/domain/src/meetings.ts`
- Esempio: `apps/api/src/meetings/meetings.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/meetings`, poi `pnpm check`
- Fatto quando: un test e2e prova che «ogni martedì 10-11 a blocchi di 10 minuti» crea gli
  orari fino a una data, saltando le chiusure del calendario
- Chi: —

### MEE-2 — Colloqui generali

- File: `apps/api/src/meetings/meetings.service.ts`
- Esempio: `apps/api/src/meetings/meetings.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/meetings`, poi `pnpm check`
- Fatto quando: un test e2e prova un pomeriggio di colloqui con tutti i docenti della classe e una
  prenotazione per docente per famiglia
- Chi: —

### MEE-3 — Colloqui online e promemoria

- File: `apps/api/src/meetings/meetings.service.ts`, `apps/api/src/common/notify.ts`
- Esempio: le notifiche dei colloqui in `apps/api/src/meetings/meetings.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/meetings`, poi `pnpm check`
- Fatto quando: un test e2e prova che un orario online ha il collegamento visibile solo a chi ha
  prenotato e che la prenotazione mette in coda un promemoria
- Chi: —

### TT-1 — Orari delle ore per plesso

- File: `apps/api/src/timetable/day-hours.ts`, `packages/db/src/schema/timetable.ts`
- Esempio: `apps/api/src/timetable/timetable.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/timetable src/register`, poi `pnpm check`
- Fatto quando: un test e2e prova due plessi con la prima ora a orari diversi e i minuti dei
  ritardi ricavati dall'orario del plesso
- Chi: —

### TT-2 — Monte ore personalizzato per studente

- File: `apps/api/src/students/validity.ts`, `packages/domain/src/attendance.ts`
- Esempio: `apps/api/src/students/validity.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/attendance.test.ts`, poi `pnpm check`
- Fatto quando: un test prova che uno studente con esonero o orario ridotto ha il proprio monte ore
  e il proprio limite di assenze
- Chi: —

### TT-3 — Importazione dell'orario da un software d'orario

- File: `apps/api/src/timetable/timetable.service.ts`, `packages/domain/src/csv.ts`
- Esempio: le importazioni CSV in `apps/api/src/secretariat/secretariat.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/timetable`, poi `pnpm check`
- Fatto quando: un test e2e prova l'anteprima e l'applicazione tutto o niente di un file d'orario,
  con le righe errate elencate
- Chi: —

**Scrutini e recupero**

### SCR-1 — Ricalcolo delle proposte dopo l'apertura

- File: `apps/api/src/scrutiny/scrutiny.service.ts`
- Esempio: `apps/api/src/scrutiny/scrutiny.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/scrutiny`, poi `pnpm check`
- Fatto quando: un test e2e prova che un voto aggiunto dopo l'apertura cambia la proposta solo con
  un ricalcolo esplicito, e mai dopo la chiusura
- Chi: —

### SCR-2 — Giudizi di religione e dell'attività alternativa

- File: `apps/api/src/scrutiny/scrutiny.service.ts`, `packages/domain/src/scrutiny.ts`
- Esempio: il comportamento in `packages/domain/src/scrutiny.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/scrutiny`, poi `pnpm check`
- Fatto quando: un test e2e prova un giudizio (non un voto) per chi si avvale e per chi fa
  l'attività alternativa, e nessuno per gli altri
- Chi: —

### SCR-3 — Tabellone pubblicato alle famiglie

- File: `apps/api/src/scrutiny/outcomes.service.ts`, `apps/api/src/scrutiny/outcomes.controller.ts`
- Esempio: `apps/api/src/scrutiny/outcomes.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/scrutiny`, poi `pnpm check`
- Fatto quando: un test e2e prova che le famiglie della classe vedono solo «ammesso / non ammesso»
  (senza voti, indicazioni del Garante) dopo la pubblicazione e non prima
- Chi: —

### SCR-4 — PDF della pagella

- File: `apps/api/src/scrutiny/outcomes.service.ts`
- Esempio: i dati della pagella in `apps/api/src/scrutiny/outcomes.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/scrutiny`, poi `pnpm check`
- Fatto quando: un test e2e prova che la famiglia scarica un PDF della pagella a scrutinio chiuso
  (tipo PDF) e riceve 403 per un altro studente
- Chi: —

### SCR-5 — Elaborato di cittadinanza per comportamento 6

- File: `packages/domain/src/outcomes.ts`, `apps/api/src/scrutiny/outcomes.service.ts`
- Esempio: le prove di recupero (`recovery_results`) in `apps/api/src/scrutiny/outcomes.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/scrutiny`, poi `pnpm check`
- Fatto quando: un test e2e prova che con comportamento 6 l'esito di settembre richiede l'elaborato
  valutato; la norma resta «Da verificare» in `docs/decisions.md`
- Chi: —

### REC-1 — Prenotazione degli sportelli dagli studenti

- File: `apps/api/src/support/support.service.ts`, `apps/api/src/support/support.controller.ts`
- Esempio: le prenotazioni dei colloqui in `apps/api/src/meetings/meetings.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/support`, poi `pnpm check`
- Fatto quando: un test e2e prova che uno studente prenota un incontro di sportello fino alla
  capienza e che il successivo riceve 409
- Chi: —

### REC-2 — Comunicazione formale di non avvalimento dei corsi di recupero

- File: `apps/api/src/support/support.service.ts`
- Esempio: i moduli in `apps/api/src/consents/consents.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/support`, poi `pnpm check`
- Fatto quando: un test e2e prova che la famiglia di uno studente con carenza dichiara una volta di
  non avvalersi del corso (O.M. 92/2007, art. 7) e che la scuola lo vede nei candidati
- Chi: —

**Famiglie, consensi e uscite**

### FAM-1 — Consenso dello studente maggiorenne per area

- File: `packages/domain/src/guardianship.ts`, `apps/api/src/families/families.service.ts`
- Esempio: `adult_guardian_access` in `packages/domain/src/guardianship.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/guardianship.test.ts`,
  `pnpm --filter @registro/api exec vitest run src/families`, poi `pnpm check`
- Fatto quando: un test e2e prova che lo studente maggiorenne toglie ai genitori i voti ma lascia le
  comunicazioni, e che la scelta della scuola resta il default
- Chi: —

### TRIP-1 — Accompagnatore in più per studenti con disabilità

- File: `packages/domain/src/trips.ts`, `apps/api/src/trips/trips.service.ts`
- Esempio: `packages/domain/src/trips.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/trips`, poi `pnpm check`
- Fatto quando: un test e2e prova che l'approvazione è rifiutata senza l'accompagnatore in più
  quando partecipa uno studente con PEI (senza esporre il PEI)
- Chi: —

### TRIP-2 — Ore svolte dagli accompagnatori

- File: `apps/api/src/trips/trips.service.ts`, `packages/db/src/schema/trips.ts`
- Esempio: la banca delle ore in `apps/api/src/cover/cover.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/trips`, poi `pnpm check`
- Fatto quando: un test e2e prova che le ore fuori orario di un accompagnatore sono registrate per
  docente e uscita (il compenso resta fuori)
- Chi: —

**Segreteria**

### SEG-1 — Copia di cattedre e orario al nuovo anno

- File: `apps/api/src/secretariat/secretariat.service.ts`
- Esempio: il passaggio d'anno in `apps/api/src/secretariat/secretariat.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/secretariat`, poi `pnpm check`
- Fatto quando: un test e2e prova che, a scelta, il passaggio d'anno copia cattedre e orario sulle
  classi nuove, con anteprima
- Chi: —

### SEG-2 — Email di attivazione per i docenti importati senza password

- File: `apps/api/src/secretariat/secretariat.service.ts`, `apps/api/src/auth/accounts.ts`
- Esempio: `apps/api/src/common/notify.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/secretariat src/auth`, poi `pnpm check`
- Fatto quando: un test e2e prova che un docente importato riceve in coda un invito con un token
  monouso a scadenza con cui sceglie la password
- Chi: —

### SEG-3 — Ritiro entro il 15 marzo

- File: `packages/domain/src/secretariat.ts`, `apps/api/src/students/validity.ts`
- Esempio: `packages/domain/src/secretariat.test.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/secretariat.test.ts`, poi `pnpm check`
- Fatto quando: un test prova l'effetto del ritiro entro il 15 marzo sulla validità e sullo
  scrutinio (C.M. 20/2011, «Da verificare» in `docs/decisions.md`)
- Chi: —

### SEG-4 — Codice fiscale dello studente aggiunto o corretto

- File: `apps/api/src/people/people.controller.ts`, `apps/api/src/people/people.service.ts`
- Esempio: `packages/domain/src/tax-code.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/people src/payments`, poi `pnpm check`
- Fatto quando: un test e2e prova che la segreteria aggiunge o corregge il codice fiscale (con il
  valore vecchio in `audit_log`) e che poi l'avviso pagoPA non dà più `debtor_tax_code_missing`
- Chi: —

**Personale e ruoli**

### RUO-1 — Vista del referente PCTO

- File: `apps/api/src/mandatory-hours/mandatory-hours.service.ts`, `packages/domain/src/permissions.ts`
- Esempio: il referente di Educazione civica in `apps/api/src/mandatory-hours/mandatory-hours.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/mandatory-hours`, poi `pnpm check`
- Fatto quando: un test e2e prova che il referente PCTO vede le ore PCTO di tutte le classi e un
  docente qualsiasi riceve 403
- Chi: —

### RUO-2 — Elenco del solo personale

- File: `apps/api/src/people/people.controller.ts`, `apps/api/src/people/people.service.ts`
- Esempio: `GET /members` in `apps/api/src/people/people.controller.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/people`, poi `pnpm check`
- Fatto quando: un test e2e prova che l'area del personale elenca docenti e ATA senza famiglie e
  studenti
- Chi: —

### RUO-3 — Chi assegna i ruoli del personale non di dirigenza

- File: `packages/domain/src/permissions.ts`, `apps/api/src/people/people.service.ts`
- Esempio: `mayGrantRole` in `packages/domain/src/permissions.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/people`, poi `pnpm check`
- Fatto quando: decisione in `docs/decisions.md` (oggi l'amministrazione del registro) e un test e2e
  che la prova
- Chi: —

### PERS-1 — Sportello del personale: notifiche a richiedente e a chi decide

- File: `apps/api/src/staff-requests/staff-requests.service.ts`, `packages/domain/src/vocabulary.ts`
- Esempio: `apps/api/src/common/notify.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/staff-requests`, poi `pnpm check`
- Fatto quando: un test e2e prova una notifica in coda a chi decide alla presentazione e al
  richiedente alla decisione, senza il tipo della domanda nel testo
- Chi: —

### PERS-2 — Sportello del personale: allegati alla domanda

- File: `apps/api/src/attachments/owner-access.ts`, `packages/domain/src/vocabulary.ts`
- Esempio: gli allegati `protocol_entry` in `apps/api/src/attachments/owner-access.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/attachments src/staff-requests`, poi `pnpm check`
- Fatto quando: un test e2e prova che il richiedente allega un'autocertificazione e che la vedono
  solo lui e chi decide
- Chi: —

### PERS-3 — Limiti del CCNL come parametri della scuola

- File: `packages/domain/src/staff-requests.ts`, `packages/db/src/schema/schools.ts`
- Esempio: `POST /school/plan-deadlines` in `apps/api/src/student-plans/plan-cycle.controller.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/staff-requests`, poi `pnpm check`
- Fatto quando: un test e2e prova che la scuola cambia giorni di preavviso e limiti e che le
  domande li rispettano
- Chi: —

### PERS-4 — Limiti per persona e saldo dei giorni residui

- File: `packages/domain/src/staff-requests.ts`, `apps/api/src/staff-requests/staff-requests.service.ts`
- Esempio: `packages/domain/src/staff-requests.test.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/staff-requests.test.ts`, poi `pnpm check`
- Fatto quando: un test prova il saldo di ferie e permessi dato anzianità, orario settimanale e
  part-time, e una domanda oltre il saldo è rifiutata
- Chi: —

### PERS-5 — Delega del DS al vicario

- File: `packages/domain/src/permissions.ts`, `apps/api/src/staff-requests/staff-requests.service.ts`
- Esempio: `apps/api/src/me/staff-roles.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/staff-requests src/me`, poi `pnpm check`
- Fatto quando: un test e2e prova che con una delega datata il vicario decide le domande dei
  docenti, e senza delega no
- Chi: —

### PERS-6 — Recupero dei permessi brevi entro due mesi

- File: `packages/domain/src/cover.ts`, `apps/api/src/substitutions/substitutions.service.ts`
- Esempio: la banca delle ore in `apps/api/src/cover/cover.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/cover src/staff-requests`, poi `pnpm check`
- Fatto quando: un test e2e prova che i minuti dovuti di un permesso breve hanno una scadenza a due
  mesi e compaiono come scaduti dopo (anche per le supplenze)
- Chi: —

### PERS-7 — Ferie dei docenti nei periodi di lezione e visita fiscale

- File: `packages/domain/src/staff-requests.ts`, `docs/decisions.md`
- Esempio: `packages/domain/src/staff-requests.test.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/staff-requests.test.ts`, poi `pnpm check`
- Fatto quando: un test prova il limite delle ferie nei giorni di lezione (art. 13, c. 9) e la
  richiesta di visita fiscale ha una decisione in `docs/decisions.md`
- Chi: —

**Delibere**

### DEL-1 — Votazione segreta

- File: `packages/domain/src/deliberations.ts`, `apps/api/src/deliberations/deliberations.service.ts`
- Esempio: la votazione palese in `apps/api/src/deliberations/deliberations.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/deliberations`, poi `pnpm check`
- Fatto quando: un test e2e prova una votazione segreta con i soli totali registrati
- Chi: —

### DEL-2 — Presenze per punto all'ordine del giorno

- File: `apps/api/src/deliberations/deliberations.service.ts`, `apps/api/src/bodies/bodies.service.ts`
- Esempio: il numero legale in `packages/domain/src/deliberations.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/deliberations`, poi `pnpm check`
- Fatto quando: un test e2e prova che chi esce prima di un punto non conta nel numero legale di
  quella delibera
- Chi: —

### DEL-3 — Regole delle delibere come colonne della scuola

- File: `packages/domain/src/deliberations.ts`, `packages/db/src/schema/schools.ts`
- Esempio: `convocation_notice_days` in `packages/db/src/schema/schools.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/deliberations`, poi `pnpm check`
- Fatto quando: un test e2e prova un numero legale diverso deciso dal regolamento della scuola
- Chi: —

### DEL-4 — Delibera pubblicata all'albo

- File: `apps/api/src/deliberations/deliberations.service.ts`, `apps/api/src/albo/albo.service.ts`
- Esempio: il collegamento a protocollo, delibera o circolare in `apps/api/src/albo/albo.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/deliberations src/albo`, poi `pnpm check`
- Fatto quando: un test e2e prova che una delibera approvata del consiglio d'istituto si pubblica
  all'albo in un passo, una volta
- Chi: —

**Protocollo e albo**

### PROT-1 — Registro giornaliero inviato in conservazione

- File: `apps/api/src/protocol/protocol.service.ts`
- Esempio: il driver finto in `apps/api/src/payment-gateway/fake.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/protocol`, poi `pnpm check`
- Fatto quando: un'interfaccia verso il conservatore con driver finto e un test e2e che prova
  l'invio del registro del giorno prima, una volta, con l'esito registrato
- Chi: —

### PROT-2 — Segnatura di protocollo

- File: `packages/domain/src/protocol.ts`, `apps/api/src/protocol/protocol.service.ts`
- Esempio: `packages/domain/src/protocol.test.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/protocol.test.ts`, poi `pnpm check`
- Fatto quando: un test prova la segnatura con codice IPA, AOO e metadati delle Linee guida AgID
  (fonte in `docs/decisions.md`)
- Chi: —

### PROT-3 — PEC in entrata e in uscita

- File: `apps/api/src/protocol/protocol.service.ts`
- Esempio: l'interfaccia `apps/api/src/storage/storage.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/protocol`, poi `pnpm check`
- Fatto quando: interfaccia PEC con driver finto e un test e2e che prova un messaggio in entrata
  protocollato con l'impronta
- Chi: —

### PROT-4 — Fascicoli

- File: `packages/db/src/schema/protocol.ts`, `apps/api/src/protocol/protocol.service.ts`
- Esempio: `apps/api/src/textbooks/` (modulo completo)
- Controllo: `pnpm --filter @registro/api exec vitest run src/protocol`, poi `pnpm check`
- Fatto quando: un test e2e prova un fascicolo sulla classificazione del titolario con le
  registrazioni collegate
- Chi: —

### PROT-5 — Registro di emergenza

- File: `apps/api/src/protocol/protocol.service.ts`, `packages/domain/src/protocol.ts`
- Esempio: `apps/api/src/protocol/protocol.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/protocol`, poi `pnpm check`
- Fatto quando: un test e2e prova le registrazioni di emergenza riportate nel registro ordinario con
  il collegamento tra i due numeri
- Chi: —

### PROT-6 — Registrazioni riservate

- File: `apps/api/src/protocol/protocol.service.ts`, `packages/db/src/schema/protocol.ts`
- Esempio: la visibilità ristretta in `apps/api/src/discipline/discipline.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/protocol`, poi `pnpm check`
- Fatto quando: un test e2e prova che una registrazione riservata la leggono solo DS, DSGA e chi è
  indicato (oggi tutta la segreteria legge ogni voce)
- Chi: —

### ALBO-1 — Albo per i siti delle scuole (CORS o pagina pubblica)

- File: `apps/api/src/albo/public.controller.ts`, `apps/api/src/main.ts`
- Esempio: `apps/api/src/albo/albo.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/albo`, poi `pnpm check`
- Fatto quando: decisione in `docs/decisions.md` e un test che prova la rotta pubblica leggibile dal
  sito della scuola
- Chi: —

### ALBO-2 — Limiti di frequenza sulle rotte pubbliche

- File: `apps/api/src/main.ts`, `apps/api/src/albo/public.controller.ts`
- Esempio: `apps/api/src/config.ts` (parametri validati all'avvio)
- Controllo: `pnpm --filter @registro/api exec vitest run src/albo`, poi `pnpm check`
- Fatto quando: un test e2e prova 429 oltre il limite sulle rotte pubbliche, con il limite in
  configurazione
- Chi: —

### ALBO-3 — Referto di avvenuta pubblicazione

- File: `apps/api/src/albo/albo.service.ts`, `apps/api/src/albo/albo.controller.ts`
- Esempio: il registro giornaliero in `apps/api/src/protocol/register.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/albo`, poi `pnpm check`
- Fatto quando: un test e2e prova il referto di un atto a fine pubblicazione, con date e impronta
- Chi: —

### ALBO-4 — Pubblicare un documento già protocollato senza ricaricarlo

- File: `apps/api/src/albo/albo.service.ts`
- Esempio: l'allegato con l'impronta registrata in `apps/api/src/attachments/owner-access.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/albo`, poi `pnpm check`
- Fatto quando: un test e2e prova che l'atto all'albo usa il file della registrazione di protocollo,
  con la stessa impronta
- Chi: —

### ALBO-5 — Scadenza dei dati di Amministrazione trasparente

- File: `apps/api/src/albo/transparency.service.ts`, `packages/domain/src/albo.ts`
- Esempio: lo stato in pubblicazione / archivio in `packages/domain/src/albo.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/albo.test.ts`, poi `pnpm check`
- Fatto quando: un test prova che un contenuto dopo cinque anni passa in archivio e non è più nelle
  pagine pubbliche
- Chi: —

### ALBO-6 — Atti con dati oscurati in due versioni

- File: `apps/api/src/albo/albo.service.ts`, `packages/db/src/schema/albo.ts`
- Esempio: `apps/api/src/albo/albo.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/albo`, poi `pnpm check`
- Fatto quando: un test e2e prova che il pubblico scarica la versione oscurata e la segreteria
  l'originale
- Chi: —

**Piani (PEI, PDP, PFI)**

### PLAN-1 — Vocabolario delle misure comuni

- File: `packages/domain/src/student-plans.ts`, `packages/contracts/src/student-plans.ts`
- Esempio: `PLAN_MEASURE_KINDS` in `apps/api/src/common/vocabulary.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/common src/student-plans`, poi `pnpm check`
- Fatto quando: un elenco di misure frequenti (con codice stabile) è proposto alla scrittura e un test
  prova che domain e contracts coincidono
- Chi: —

### PLAN-2 — Allegati e conservazione dei piani

- File: `apps/api/src/attachments/owner-access.ts`, `docs/compliance/gdpr.md`
- Esempio: i permessi dell'atto in `apps/api/src/attachments/owner-access.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/attachments`, poi `pnpm check`
- Fatto quando: un test e2e prova un allegato a una versione di PEI con l'accesso ristretto del PEI;
  i tempi di conservazione concordati con il DPO sono in `docs/compliance/gdpr.md`
- Chi: —

### PLAN-3 — Chi deve un piano prima di averne una versione

- File: `apps/api/src/student-plans/plan-queries.ts`, `packages/db/src/schema/student-plans.ts`
- Esempio: le scadenze in `apps/api/src/student-plans/plan-cycle.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/student-plans`, poi `pnpm check`
- Fatto quando: un test e2e prova che uno studente con certificazione L. 104/1992 o diagnosi DSA
  registrata compare tra chi deve un PEI o un PDP anche senza versioni
- Chi: —

### PLAN-4 — Notifica alla famiglia di una versione da firmare

- File: `apps/api/src/student-plans/plan-cycle.service.ts`, `packages/domain/src/vocabulary.ts`
- Esempio: `apps/api/src/common/notify.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/student-plans src/common`, poi `pnpm check`
- Fatto quando: un tipo di notifica nuovo (aggiunto, non rinominato) e un test e2e che prova la
  notifica ai tutori non esclusi all'approvazione
- Chi: —

### PLAN-5 — Firma dello studente maggiorenne e dei componenti del GLO

- File: `apps/api/src/student-plans/plan-cycle.service.ts`
- Esempio: la firma della famiglia in `apps/api/src/student-plans/plan-cycle.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/student-plans`, poi `pnpm check`
- Fatto quando: un test e2e prova la firma dello studente maggiorenne e la presenza registrata dei
  componenti del GLO senza account
- Chi: —

### PLAN-6 — Promemoria delle scadenze dei piani

- File: `apps/api/src/student-plans/plan-cycle.service.ts`, `apps/api/src/common/notify.ts`
- Esempio: `GET /school/plan-deadlines` in `apps/api/src/student-plans/plan-cycle.controller.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/student-plans`, poi `pnpm check`
- Fatto quando: un test prova che a N giorni dalla scadenza un promemoria va in coda al referente
  inclusione e al coordinatore
- Chi: —

**Pagamenti**

### PAG-1 — Adesione a pagoPA

- File: fuori dal codice; esito in `docs/decisions.md`
- Esempio: —
- Controllo: —
- Fatto quando: scelto il partner tecnologico o intermediario (o PagoInRete) con il codice IPA della
  scuola
- Chi: — (serve l'umano)

### PAG-2 — Driver vero di `PaymentGateway`

- File: `apps/api/src/payment-gateway/payment-gateway.ts`, `apps/api/src/config.ts`
- Esempio: `apps/api/src/payment-gateway/fake.ts`, `apps/api/src/payment-gateway/gateway.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payment-gateway`, poi `pnpm check`
- Fatto quando: un driver per il partner scelto con i test del contratto di `gateway.test.ts` verdi
  contro un server finto
- Chi: —

### PAG-3 — Avviso stampabile con QR code e ricevuta

- File: `apps/api/src/payments/payments.service.ts`, `apps/api/src/payments/payments.controller.ts`
- Esempio: `apps/api/src/payments/payments.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payments`, poi `pnpm check`
- Fatto quando: un test e2e prova il PDF dell'avviso con i dati dell'ente creditore e il QR code, e la
  ricevuta di un avviso pagato
- Chi: —

### PAG-4 — Esito del pagamento notificato dal partner

- File: `apps/api/src/payments/payments.controller.ts`, `apps/api/src/payments/payments.service.ts`
- Esempio: le rotte pubbliche in `apps/api/src/albo/public.controller.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payments`, poi `pnpm check`
- Fatto quando: un test e2e prova che una callback firmata segna l'avviso pagato e una con firma
  sbagliata riceve 401
- Chi: —

### PAG-5 — Riconciliazione periodica e posizioni orfane

- File: `apps/api/src/payments/payments.service.ts`
- Esempio: `refresh` in `apps/api/src/payments/payments.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payments`, poi `pnpm check`
- Fatto quando: un test prova che la riconciliazione aggiorna gli avvisi aperti e annulla presso il
  partner le posizioni aperte da una transazione fallita
- Chi: —

### PAG-6 — Rimborso di un avviso pagato

- File: `apps/api/src/payments/payments.service.ts`, `packages/domain/src/payments.ts`
- Esempio: l'annullamento in `apps/api/src/payments/payments.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payments`, poi `pnpm check`
- Fatto quando: un test e2e prova un rimborso con motivo e autore, una volta, solo su un avviso pagato
- Chi: —

### PAG-7 — Rate (acconto e saldo) e stato per uscita

- File: `packages/domain/src/payments.ts`, `apps/api/src/payments/payments.service.ts`
- Esempio: lo stato per classe in `apps/api/src/payments/payments.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payments`, poi `pnpm check`
- Fatto quando: un test e2e prova un piano in due rate per i partecipanti di un viaggio e lo stato
  dei pagamenti per quel viaggio
- Chi: —

**Piattaforma**

### API-1 — Formato degli errori API uniforme

- File: `apps/api/src/common/api-exception.filter.ts`, `packages/contracts/src/errors.ts`
- Esempio: `apps/api/src/common/api-errors.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/common`, poi `pnpm check`
- Fatto quando: un test prova che 400, 403, 404, 409 e 500 rispettano `ApiErrorSchema` con il
  `requestId`
- Chi: —

### API-2 — Logging strutturato con id della richiesta

- File: `apps/api/src/main.ts`, `apps/api/src/common/api-exception.filter.ts`
- Esempio: la regola in `docs/rules/privacy-ai.md` (mai dati personali nei log)
- Controllo: `pnpm --filter @registro/api test`, poi `pnpm check`
- Fatto quando: ogni riga di log è JSON con id della richiesta e un test prova che corpo, email e
  nomi non finiscono nel log
- Chi: —

### OPS-1 — Dockerfile di produzione per api e web

- File: `docker/`, `docs/deploy.md`
- Esempio: `docker/postgres-init`
- Controllo: `docker build` delle due immagini, poi `pnpm check`
- Fatto quando: le due immagini si costruiscono, girano come utente non root e `docs/deploy.md` dice
  come avviarle
- Chi: —

### PWA-1 — Icone PNG 192/512 per l'installazione

- File: `apps/web/public`, `apps/web/src/app/manifest.ts`
- Esempio: `apps/web/public/icon.svg`
- Controllo: `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: il manifest elenca le PNG 192 e 512 (anche `maskable`) e Chrome propone
  l'installazione
- Chi: —

### WEBT-1 — Test end-to-end della webapp in CI

- File: `apps/web/package.json`, `.github/workflows/ci.yml`
- Esempio: la prova manuale con Playwright descritta in `docs/devlog.md` (20/10)
- Controllo: il nuovo script di test della webapp, poi `pnpm check`
- Fatto quando: un test Playwright prova accesso, firma e voto contro l'API con il database di test,
  e gira nella CI
- Chi: —

**Interfaccia web**

Ogni scheda è una o più pagine in `apps/web/src/app`, che legge e scrive solo dall'API e valida
le risposte con `@registro/contracts` (regole in `apps/web/AGENTS.md`, colori e componenti in
`docs/ui-design.md`). Il menu viene da `GET /me/permissions`. Una scheda per gruppo di moduli:
se è grande, prima spezzala qui in una scheda per pagina.

> **Dal 21/10 la webapp esiste** (`apps/web/AGENTS.md`): cruscotto, registro di classe, voti, agenda, comunicazioni, colloqui, orario, scrutini, PEI/PDP, segreteria di base, famiglie e studenti. Le schede WEB qui sotto valgono per le parti ancora mancanti: prima di cominciarne una, guarda cosa c'è già. I compiti più piccoli sono in «Schermate da fare (webapp)».

### WEB-1 — Cruscotto del docente

- File: `apps/web/src/app/page.tsx`, `apps/web/src/components/shell.tsx`
- Esempio: `apps/web/src/app/(app)/segreteria`
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: il docente vede ore da firmare, giustificazioni e studenti a rischio da
  `GET /me/today`, provato in un browser senza errori in console e solo con la tastiera
- Chi: —

### WEB-2 — Registro di classe completo

- File: la pagina della classe in `apps/web/src/app/(app)/classi`
- Esempio: la pagina della classe esistente in `apps/web/src/app/(app)/classi`
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: dalla pagina della classe si firma con il ruolo, si vede la supplenza, si danno
  compiti con consegna, ritardi e uscite con l'ora, fuori classe, annotazioni; provato in un browser
- Chi: —

### WEB-3 — Agenda, verifiche, comunicazioni e colloqui

- File: pagine nuove in `apps/web/src/app`
- Esempio: `apps/web/src/app/(app)/segreteria`
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: un docente fissa una verifica con il controllo del limite, una famiglia prende
  visione di una comunicazione e prenota un colloquio; provato in un browser
- Chi: —

### WEB-4 — Orario, calendario e parametri della scuola

- File: pagine nuove in `apps/web/src/app`
- Esempio: `apps/web/src/app/(app)/segreteria`
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: la presidenza vede e cambia orario, date di lezione, chiusure e parametri della
  scuola; provato in un browser
- Chi: —

### WEB-5 — Scrutini, esiti, carenze e recupero

- File: pagine nuove in `apps/web/src/app`
- Esempio: la pagina della classe esistente in `apps/web/src/app/(app)/classi`
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: il consiglio fa uno scrutinio dall'apertura alla chiusura con esiti e carenze, il
  docente tiene il registro di un corso di recupero, la famiglia vede pagella e corsi; provato in un
  browser
- Chi: —

### WEB-6 — PEI, PDP, PFI e GLO

- File: pagine nuove in `apps/web/src/app`
- Esempio: la scheda studente in `apps/web/src/app/(app)/studenti`
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: il referente inclusione scrive una versione, il GLO la approva, la famiglia la firma,
  i docenti vedono le misure; provato in un browser
- Chi: —

### WEB-7 — Famiglie: tutela, deleghe, moduli, messaggi e notifiche

- File: pagine nuove in `apps/web/src/app`
- Esempio: la scheda studente in `apps/web/src/app/(app)/studenti`
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: un genitore dà una delega, risponde a un modulo, scrive a un docente e sceglie le
  notifiche; la segreteria esclude un tutore; provato in un browser
- Chi: —

### WEB-8 — Uscite, viaggi e pagamenti

- File: pagine nuove in `apps/web/src/app`
- Esempio: `apps/web/src/app/(app)/segreteria`
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: un docente propone un'uscita, la presidenza la approva, la segreteria crea gli avvisi
  per i partecipanti e la famiglia vede il proprio avviso; provato in un browser
- Chi: —

### WEB-9 — Personale: assenze, ore scoperte, sportello e ruoli

- File: pagine nuove in `apps/web/src/app`, `apps/web/src/components/shell.tsx`
- Esempio: `apps/web/src/app/(app)/segreteria`
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: la vicepresidenza copre un'ora scoperta, un docente chiede un permesso e il DS lo
  decide, i ruoli nuovi hanno etichette e menu dalle capacità; provato in un browser
- Chi: —

### WEB-10 — Segreteria: iscrizioni, passaggio d'anno, importazioni

- File: pagine nuove in `apps/web/src/app`
- Esempio: `apps/web/src/app/(app)/segreteria`
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: la segreteria crea la struttura, importa un CSV con anteprima, cambia classe a uno
  studente e fa il passaggio d'anno con anteprima; provato in un browser
- Chi: —

### WEB-11 — Documenti, allegati, organi collegiali e delibere

- File: pagine nuove in `apps/web/src/app`
- Esempio: `apps/web/src/app/(app)/segreteria`
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: un docente consegna il programma svolto, la presidenza convoca un consiglio, si
  registrano presenze, verbale e una delibera; provato in un browser
- Chi: —

### WEB-12 — Circolari, protocollo, albo e trasparenza

- File: pagine nuove in `apps/web/src/app`
- Esempio: `apps/web/src/app/(app)/segreteria`
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: la segreteria scrive una circolare e il DS la firma, si protocolla un documento, si
  pubblica un atto all'albo e la pagina pubblica si legge senza accesso; provato in un browser
- Chi: —

### WEB-13 — Statistiche, prenotazioni, libri di testo e competenze

- File: pagine nuove in `apps/web/src/app`
- Esempio: `apps/web/src/app/(app)/segreteria`
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: la presidenza vede le statistiche di una classe, un docente prenota un'aula, propone
  un libro e compila la certificazione delle competenze; provato in un browser
- Chi: —
### WEBAPI — API che la webapp aspetta

Trovate costruendo la webapp il 21/10. Ognuna è un endpoint piccolo: esempio da copiare il modulo indicato, controllo `pnpm check`, fatto quando la webapp usa l'endpoint al posto del ripiego.

| Voce | Dove | Chi |
|------|------|-----|
| API per la webapp: comunicazioni inviate da me (`GET /me/communications/sent`): oggi l'autore ritrova solo quelle in cui è anche destinatario | `apps/api/src/communications` | |
| API per la webapp: tutori di uno studente (`GET /students/:id/guardianships`), per la scheda della segreteria | `apps/api/src/people` | |
| API per la webapp: collegare uno studente al suo account (`POST /students/:id/account`); oggi lo fa solo lo script di prova | `apps/api/src/people` | |
| API per la webapp: argomenti delle lezioni per famiglie e studenti («fatto in classe oggi»); `GET /classes/:id/lessons` risponde 403 | `apps/api/src/register` | |
| API per la webapp: nome della classe in `GET /me/students` o nella scheda (le famiglie non leggono `/classes`) | `apps/api/src/me` | |
| API per la webapp: cruscotto della segreteria (ore non firmate di ieri per classe, giustificazioni oltre N giorni, famiglie senza primo accesso, coordinatore per classe) | `apps/api/src/today` | |
| API per la webapp: medie per periodo e statistiche di classe (oggi la web mostra le medie dell'anno di `/overview`) | `apps/api/src/students` | |
| API per la webapp: orario e agenda del docente su tutte le classi (`GET /me/timetable`, `GET /me/agenda`); oggi la web fa una chiamata per classe | `apps/api/src` | |
| API per la webapp: maggiore età in `GET /me/students`, per mostrare allo studente se può giustificarsi | `apps/api/src/me` | |
| API per la webapp: media della classe e materie sotto il 6 calcolate dall'API (oggi le calcola la web, contro la regola 3) | `apps/api/src/students` | |

## Schermate da fare (webapp)

Compiti piccoli e autosufficienti per chi lavora con poco contesto: leggi solo `apps/web/AGENTS.md`
e usa il comando `/nuova-schermata` (`.opencode/commands/nuova-schermata.md`). Per ognuno:
endpoint, schermata da copiare, controllo, quando è finito. Il controllo è sempre
`pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test && pnpm layers`;
«finito» vuol dire anche: voce nella barra laterale per i ruoli giusti, stato vuoto che dice cosa
fare, nessun errore di axe, riga in `docs/devlog.md`.

**Con l'API che c'è già**

| Schermata | Endpoint | Esempio da copiare | Finito quando | Chi |
|-----------|----------|--------------------|---------------|-----|
| Gruppi di classe (religione, lingue, articolazioni) in segreteria | `GET/POST /study-groups`, `POST /study-groups/:id/members` | `/segreteria/classi` | si crea un gruppo e ci si aggiungono iscritti di una classe | |
| Ritiro o trasferimento in uscita nella scheda della segreteria | `POST /enrollments/:id/end` | `/segreteria/studenti/[id]` (Cambia classe) | lo studente sparisce dalla classe dal giorno dopo e lo storico resta | |
| Annullare un'attività di PCTO, un provvedimento, una nota sanitaria | `POST /pcto-activities/:id/cancel`, `/disciplinary-measures/:id/cancel`, `/health-notes/:id/cancel` | `studenti/[id]` (Esoneri, «Annulla») | ogni voce ha «Annulla» con motivo per chi può | |
| Annullare un compito assegnato e un fuori classe | `POST /homework-assignments/:id/cancel`, `POST /out-of-class/:id/cancel` | `apps/web/src/components/register/hours-table.tsx` | dalla riga dell'ora e dall'appello | |
| Accettare una giustificazione in deroga (coordinatore) | `POST /justifications/:id/accept` con `countsAsDerogation` | `/oggi` (Da sistemare) | casella «Rientra nelle deroghe» accanto ad «Accetta» | |
| Lista di evacuazione a un'ora esatta | `GET /classes/:id/evacuation-list?time=HH:MM` | `/classi/[id]/evacuazione` | campo ora accanto alla scelta dell'ora | |
| Lezioni di un gruppo (religione, lingue) nel registro | `POST /lessons` con `studyGroupId` | `apps/web/src/components/register/hours-table.tsx` | il docente di un gruppo firma solo per il gruppo | |

**Con l'API scritta il 21/10 (rotte e voci di menu ci sono già, con `ComingSoon`: sostituiscilo con la schermata vera)**

| Schermata | Rotta pronta | Mockup (`docs/design/mockup/`) | Esempio da copiare | Finito quando | Chi |
|-----------|--------------|--------|--------------------|---------------|-----|
| Circolari: bozza, firma del DS, numero, protocollo, pubblicazione, presa visione e chi manca | `/segreteria/circolari` | `Circolare.dc.html` | `/comunicazioni/nuova` e `/comunicazioni/[id]` | una circolare va da bozza a pubblicata con l'iter visibile | |
| Protocollo | `/segreteria/protocollo` | — | `/segreteria/studenti` | si registra e si cerca un documento | |
| Albo online | `/segreteria/albo` | — | `/segreteria/anno` | si pubblica e si ritira un atto con le date | |
| Amministrazione trasparente | `/segreteria/trasparenza` | — | `/segreteria/classi` | le sezioni si aggiornano e mostrano la data | |
| Sportello del personale (ferie e permessi, ore scoperte) | `/segreteria/personale` | — | `/segreteria/supplenze` | una richiesta si approva e l'ora scoperta va in supplenze | |
| Pagamenti pagoPA | `/segreteria/pagamenti` | — | `/segreteria/studenti` | un avviso per classe con lo stato dei pagamenti | |
| Organi collegiali: convocazione, presenze, verbale durante la seduta, delibere | `/organi` | `Seduta.dc.html` | `/classi/[id]/scrutinio` | si apre una seduta, si scrive il verbale per punto e si registra una delibera | |
| PFI dei tutorati | `/pfi` | `PFI.dc.html` | `apps/web/src/components/plan-view.tsx` | bilancio, obiettivi per asse e revisioni in versioni | |
| Documenti del docente (piano di lavoro, programma svolto, relazione, documento del 15 maggio) | `/documenti` | — | `apps/web/src/components/plan-view.tsx` | il programma svolto parte dagli argomenti firmati | |
| Messaggi tra famiglie e docenti | `/famiglia/[sid]/messaggi` | `Genitore.dc.html` | `/comunicazioni/[id]` | una famiglia scrive a un docente negli orari ammessi | |
| Pagelle | `/famiglia/[sid]/pagelle` | — | `apps/web/src/components/student-grades.tsx` | la pagella del periodo chiuso si legge e si scarica | |
| Tutori senza accesso, deleghe al ritiro, consensi e uscite nella scheda della segreteria | `/segreteria/studenti/[id]` | `SegreteriaStudente.dc.html` | stessa pagina | le sezioni «Famiglia e persone autorizzate» e «Moduli e consensi» del mockup | |
| Autorizzazioni alle uscite dal telefono della famiglia | `/famiglia/[sid]` | `FamigliaGiustifica.dc.html` | `apps/web/src/components/family.tsx` (`JustifyForm`) | «Autorizzo / Non autorizzo» con scadenza | |

## P2

### NOT-1 — Worker delle notifiche: lettura della coda

- File: una nuova app worker in `apps/`, `.dependency-cruiser.cjs`, `docs/architecture.md`
- Esempio: `apps/api/src/common/notify.ts` (scrive la coda), `packages/db/src/schema/notifications.ts`
- Controllo: i test della nuova app, `pnpm layers`, poi `pnpm check`
- Fatto quando: un test prova che il worker prende le righe `pending` di `notification_outbox`
  dentro `withTenant()`, le segna `sent`, e due worker non prendono la stessa riga
- Chi: —

### NOT-2 — Worker: consegna email (SMTP in UE)

- File: la nuova app worker
- Esempio: l'interfaccia con driver in `apps/api/src/storage/storage.ts`
- Controllo: i test della nuova app, poi `pnpm check`
- Fatto quando: un test con un server SMTP finto prova l'invio e i tentativi fino a `failed`
- Chi: —

### NOT-3 — Worker: push (Web Push con VAPID)

- File: la nuova app worker, `apps/web/src/app/manifest.ts`
- Esempio: `apps/api/src/payment-gateway/fake.ts` (driver finto per i test)
- Controllo: i test della nuova app, poi `pnpm check`
- Fatto quando: un test prova l'invio push con un driver finto e la sottoscrizione si salva dall'API
- Chi: —

### NOT-4 — Worker: riepilogo giornaliero

- File: la nuova app worker
- Esempio: `schools.digest_time` in `packages/db/src/schema/schools.ts`
- Controllo: i test della nuova app, poi `pnpm check`
- Fatto quando: un test prova che le notifiche in modalità riepilogo partono in un solo messaggio
  all'ora della scuola
- Chi: —

### STO-1 — Fornitore S3 in UE per gli allegati

- File: `apps/api/src/storage/s3.ts`, `docs/decisions.md`
- Esempio: `apps/api/src/storage/storage.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/storage`, poi `pnpm check`
- Fatto quando: scelto il fornitore (Garage, SeaweedFS o servizio gestito) e il driver provato
  contro di esso
- Chi: —

### STO-2 — Antivirus sugli allegati

- File: `apps/api/src/attachments/attachments.service.ts`
- Esempio: il controllo del tipo vero in `packages/domain/src/files.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/attachments`, poi `pnpm check`
- Fatto quando: un test con un file di prova EICAR prova il rifiuto con codice stabile
- Chi: —

### RES-1 — Prenotazioni ricorrenti, approvazione e orario

- File: `apps/api/src/resources/resources.service.ts`, `packages/domain/src/bookings.ts`
- Esempio: `apps/api/src/resources/resources.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/resources`, poi `pnpm check`
- Fatto quando: un test e2e prova una prenotazione «ogni martedì» e il rifiuto di un laboratorio già
  occupato da una lezione dell'orario
- Chi: —

### TXB-1 — Tetti di spesa dei libri per scuola

- File: `packages/domain/src/textbooks.ts`, `apps/api/src/textbooks/textbooks.service.ts`
- Esempio: `booksCost` in `packages/domain/src/textbooks.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/textbooks`, poi `pnpm check`
- Fatto quando: un test e2e prova l'avviso di superamento del tetto per anno di corso (DM 43/2012,
  «Da verificare»)
- Chi: —

### CON-1 — Moduli che richiedono entrambi i genitori

- File: `packages/domain/src/consents.ts`, `apps/api/src/consents/consents.service.ts`
- Esempio: `apps/api/src/consents/consents.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/consents`, poi `pnpm check`
- Fatto quando: un test e2e prova che un modulo «entrambi i genitori» resta in attesa finché non
  rispondono tutti e due (c.c., art. 316, «Da verificare»)
- Chi: —

### STAT-1 — Valutazione d'impatto del rischio di dispersione

- File: `docs/compliance/gdpr.md`
- Esempio: `docs/compliance/gdpr.md`
- Controllo: `pnpm docs:check`, poi `pnpm check`
- Fatto quando: la valutazione d'impatto (GDPR, art. 35) è scritta prima dell'uso su larga scala
- Chi: —

### MOB-1 — App Capacitor iOS/Android

- File: una nuova app mobile in `apps/`, `.dependency-cruiser.cjs`, `docs/architecture.md`
- Esempio: `apps/web`
- Controllo: `pnpm layers`, poi `pnpm check`
- Fatto quando: l'app si costruisce per Android e iOS e apre la webapp con l'accesso
- Chi: —

### CLI-1 — Client TypeScript generato dall'OpenAPI

- File: un nuovo pacchetto in `packages/`, `.dependency-cruiser.cjs`
- Esempio: `packages/contracts`
- Controllo: `pnpm layers`, poi `pnpm check`
- Fatto quando: il client si genera da `/docs` e un test lo usa contro l'API di test
- Chi: —

### PUB-1 — `publiccode.yml` completo e Developers Italia

- File: `publiccode.yml`
- Esempio: —
- Controllo: il validatore di publiccode, poi `pnpm check`
- Fatto quando: il file passa il validatore ufficiale e il progetto è nel catalogo
- Chi: —

### TS-1 — TypeScript 7

- File: tutto (`package.json`)
- Esempio: —
- Controllo: `pnpm check`, `pnpm build`
- Fatto quando: NestJS supporta TypeScript 7 e il repository compila con esso
- Chi: —

## Chiuse

| Voce                                                                                                                                                                                              | Data       |
|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|------------|
| Monorepo, livelli, RLS, audit, health, PWA                                                                                                                                                        | 2026-10-17 |
| Modello dati completo del registro core con RLS, atti immutabili, validità dell'anno                                                                                                              | 2026-10-19 |
| Accesso con password, struttura SPID/CIE, metodi per ruolo, contesto scuola per richiesta                                                                                                         | 2026-10-19 |
| Endpoint del registro core e webapp per docenti e famiglie                                                                                                                                        | 2026-10-20 |
| API: cruscotto del docente, agenda e verifiche, comunicazioni con presa visione, colloqui, orario, scrutini e crediti, PEI/PDP                                                                    | 2026-10-20 |
| Firme con ruolo, supplenze autorizzate, compiti con data di consegna                                                                                                                              | 2026-10-20 |
| Ritardi e uscite con ora effettiva e autorizzazione; orario delle ore; minuti ricavati                                                                                                            | 2026-10-20 |
| Fuori classe ma presente; appello dell'ora                                                                                                                                                        | 2026-10-20 |
| Scelta sulla religione, esoneri, permessi permanenti                                                                                                                                              | 2026-10-20 |
| Annotazioni del registro di classe, comunicazioni lette in classe                                                                                                                                 | 2026-10-20 |
| Provvedimenti disciplinari con organo, tipo, date, note collegate, visibilità ristretta                                                                                                           | 2026-10-20 |
| Ore di Educazione civica e orientamento dalle lezioni; ore di PCTO per studente                                                                                                                   | 2026-10-20 |
| Lista di evacuazione; note sanitarie ristrette con lettura registrata                                                                                                                             | 2026-10-20 |
| Misure compensative e dispensative strutturate nel PEI/PDP, elenco per i docenti                                                                                                                  | 2026-10-20 |
| Calendario scolastico: festività, chiusure per scuola/plesso/classe, monte ore e cruscotto che ne tengono conto                                                                                   | 2026-10-21 |
| Esiti dello scrutinio finale, carenze, recupero e settembre, tabellone, pagella (dati), verbale, coordinatore per classe                                                                          | 2026-10-21 |
| Corsi di recupero, sportelli e potenziamento con iscrizioni, presenze ed esito, collegati alle carenze                                                                                            | 2026-10-21 |
| Più tutori, tutore escluso dal giudice, studenti maggiorenni, deleghe al ritiro                                                                                                                   | 2026-10-21 |
| Moduli e consensi con risposta, versione, scadenza, stato per classe, collegati alle comunicazioni                                                                                                | 2026-10-21 |
| Uscite didattiche e viaggi d'istruzione con partecipanti, accompagnatori, autorizzazioni, effetto su presenze e firme                                                                             | 2026-10-21 |
| Assenze del personale, ore scoperte, cruscotto delle supplenze con banca delle ore, supplenze nel cruscotto                                                                                       | 2026-10-21 |
| Messaggi tra docente e famiglia con presa visione, orari della scuola, segnalazione alla dirigenza                                                                                                | 2026-10-21 |
| Notifiche: outbox degli eventi e preferenze per utente e canale (consegna ancora da fare)                                                                                                         | 2026-10-21 |
| Allegati con storage locale e S3, tipo vero del file, permessi dell'atto collegato                                                                                                                | 2026-10-21 |
| Documenti del docente e del consiglio di classe in versioni con stato (piano di lavoro, programma svolto, relazione finale, 15 maggio)                                                            | 2026-10-21 |
| Organi collegiali: convocazioni, componenti con i rappresentanti, presenze, verbali approvati, registro degli eletti                                                                              | 2026-10-21 |
| Segreteria: storico delle iscrizioni, trasferimenti, ritiri, cambi di classe, passaggio al nuovo anno, importazioni ed esportazioni CSV                                                           | 2026-10-21 |
| Statistiche e allarmi: assenze rispetto al limite, rischio di dispersione, distribuzione dei voti, ore non firmate per docente                                                                    | 2026-10-21 |
| Prenotazione di aule e risorse con conflitti rifiutati dal database                                                                                                                               | 2026-10-21 |
| Libri di testo: adozioni e conferme con ISBN validato, decise dal collegio                                                                                                                        | 2026-10-21 |
| Certificazione delle competenze di fine biennio con modello configurabile                                                                                                                         | 2026-10-21 |
| Ruoli del personale (ATA, collaboratore del DS, referenti) con capacità per ruolo e `GET /me/permissions`                                                                                         | 2026-10-21 |
| Circolari numerate per anno con bozza, firma del DS, presa visione con scadenza, adesione allo sciopero e destinatari per plesso                                                                  | 2026-10-21 |
| PFI con tutor, GLO con verbale, approvazione e firma della famiglia di PEI/PDP/PFI, versione in vigore approvata, scadenze di legge parametriche con elenco per presidenza e referente inclusione | 2026-10-21 |
| Collegio dei docenti e consiglio d'istituto: delibere numerate con numero legale e votazione palese, collegate agli atti che autorizzano                                                          | 2026-10-21 |
| Protocollo informatico con titolario, impronta del documento, annullamento autorizzato e registro giornaliero                                                                                     | 2026-10-21 |
| Albo online con periodo di pubblicazione e archivio storico, Amministrazione trasparente a sezioni, pagine pubbliche senza accesso                                                                | 2026-10-21 |
| Sportello del personale: ferie, permessi, congedi, malattia e scioperi con protocollo automatico, decisione di DS o DSGA, assenze e banca delle ore generate                                      | 2026-10-21 |
| Pagamenti pagoPA: avvisi per studente, classe o partecipanti di un'uscita, interfaccia verso il partner con driver finto, pagamento simulato, annullamento e stato per classe                     | 2026-10-21 |
| Verifiche: limiti della scuola cambiati dall'API dalla presidenza, con la delibera (`POST /school/assessment-limits`)                                                                             | 2026-10-21 |
| Ruoli di dirigenza e DSGA assegnati solo dal dirigente                                                                                                                                            | 2026-10-21 |
| Interfaccia web completa: cruscotto, registro di classe, voti, agenda, comunicazioni, colloqui, orario, scrutini, PEI/PDP, segreteria, famiglie e studenti, ⌘K, evacuazione | 2026-10-21 |
| Test end-to-end della webapp con Playwright e axe (manca solo la CI) | 2026-10-21 |
