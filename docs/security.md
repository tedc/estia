# Sicurezza

Base per il sistema di gestione della sicurezza delle informazioni (ISO/IEC 27001:2022). La
certificazione riguarda l'**organizzazione** che gestisce il servizio, non solo il codice: questo
documento raccoglie i controlli tecnici che il codice deve già rispettare.

## Controlli già nel codice

| Controllo                               | Dove                                              |
|-----------------------------------------|---------------------------------------------------|
| Isolamento tra scuole (RLS)             | `packages/db/drizzle/0001_rls.sql`, `docs/architecture.md` |
| Minimo privilegio sul database          | ruolo `registro_app`, `docs/rules/database.md`    |
| Registro delle azioni non modificabile  | `audit_log`, solo `INSERT`/`SELECT`               |
| Test isolati dalla produzione           | `packages/db/src/test-guard.ts`                   |
| Configurazione validata all'avvio       | `apps/api/src/config.ts`                          |
| Segreti fuori dal repository            | `.gitignore`, `.env.example`                      |

## Da fare

- Secondo fattore: fatto il TOTP con codici di riserva, obbligatorio per presidenza e uffici e
  scelto dalla scuola per ruolo (SEC-4, `docs/auth.md`); restano le passkey e lo sblocco di chi
  perde telefono e codici.
- Cifratura dei backup, prova periodica di ripristino, conservazione in UE.
- Procedura di risposta agli incidenti e notifica al Garante entro 72 ore (GDPR art. 33).
- Analisi delle dipendenze in CI e aggiornamenti periodici.
- Test di penetrazione prima della prima scuola in produzione.

## Revisione del 21/10/2026: i 25 moduli API del 21/10

Revisione dei commit da `3f380bb` a `cbf5111` e `df5378b` (moduli scritti in fretta da più agenti).
Ogni problema ha un test che prima falliva; i commit sono `fix(…)` del 21/10 in `git log`.

**Verificato e a posto.** Ogni tabella con `school_id` ha RLS forzata e una policy su
`app.school_id` (controllato sul catalogo); ogni chiave esterna verso dati di scuola è composta con
`school_id`; le numerazioni (protocollo, albo, circolari, delibere) prendono il numero sotto un lock
consultivo con un indice unico, senza buchi né doppioni; gli atti hanno solo `UPDATE` sulle colonne
di annullamento con trigger; le pagine pubbliche dell'albo passano da `withTenant()` e non mostrano
chi pubblica; le migrazioni 0038–0085 sono solo aggiunte.

| Gravità | Problema                                                                      | Correzione                                                       |
|---------|-------------------------------------------------------------------------------|------------------------------------------------------------------|
| alta    | L'ufficio alunni poteva darsi il ruolo di segreteria o di referente           | `mayGrantRole`: solo ruoli di cui si hanno i poteri, mai a sé    |
| alta    | Il partner di pagamento finto era l'unico, anche in produzione                | `NODE_ENV=production` lo rifiuta; `PAYMENTS_DRIVER=none` (503)   |
| alta    | Allegati aggiunti o ritirati su documenti e verbali approvati                  | `act_approved` nell'API e trigger nel database (0086)            |
| alta    | In un'uscita era «fuori classe» anche chi non aveva l'autorizzazione          | solo chi ha la risposta `accepted`                               |
| media   | Il supplente del giorno leggeva tabellone, verbale e statistiche della classe | `requireClassTeacherAccess`                                      |
| media   | Una «nuova versione» di un modulo ritirava il modulo di un altro              | solo autore o segreteria (`not_your_form`)                       |
| media   | Lo stato di un modulo mostrava a un docente tutta la scuola                   | solo le sue classi                                               |
| media   | Le deleghe al ritiro di un tutore escluso restavano valide (anche dopo i 18)  | annullate all'esclusione, nessuna dopo i 18 anni                 |
| media   | Il tutore escluso dopo la convocazione leggeva il GLO                         | `mayReadMeeting` con `guardianMayAct`                            |
| media   | Le adesioni allo sciopero (nomi) le leggeva tutto l'ufficio                   | solo `staff.admin`, lettura registrata                           |
| media   | Il passaggio d'anno ripetuto duplicava anno e iscrizioni                      | `already_rolled_over`                                            |
| media   | Importazioni di docenti e tutori non «tutto o niente»                         | una sola transazione                                             |
| media   | Posizioni aperte presso il partner se gli avvisi non si scrivevano            | annullate presso il partner                                      |
| media   | L'archivio pubblico dell'albo mostrava per sempre l'oggetto degli atti        | oggetto e motivo nascosti nell'archivio                          |
| media   | L'oggetto a protocollo distingueva malattia e sciopero dalle ferie            | oggetto uguale per ogni domanda                                  |
| bassa   | Delibere dopo il verbale approvato; atti in riunioni annullate                | `minutes_approved`, `meeting_cancelled`                          |
| bassa   | Approvazione e nuova versione in contemporanea                                | `lockAct`                                                        |
| bassa   | Testi obbligatori vuoti accettati dal database                                | `CHECK … NOT VALID` (0086)                                       |
| bassa   | CSV: formula dopo tab o a capo                                                | `toCsv`                                                          |
| bassa   | Registro degli eletti leggibile da famiglie e studenti                        | solo personale                                                   |
| bassa   | Componenti, candidati, assenze del personale per persone non della scuola     | controllo della appartenenza                                     |
| bassa   | Domande del personale in contemporanea: limiti superati, titolario doppio     | lock per persona e per titolario                                 |

**Chiuso dopo la revisione**: i dati particolari ora richiedono la capacità `students.special`
(SEC-1, `docs/decisions.md`); il worker delle notifiche ricontrolla il destinatario (NOT-1);
l'uscita di una parte della classe lascia la lezione a chi resta e gli accompagnatori risultano
assenti (TRIP-3, quota da decidere con l'umano); i test di permesso negato che mancavano ci sono
tutti (TEST-1, nessun bug trovato). **Resta aperto** (scheda): driver vero dei pagamenti
(`docs/tasks/PAG-2.md`, con la specifica eseguibile).

**Da decidere** (nessuna scheda, servono l'umano o un esperto):
- gli allegati di una comunicazione restano scaricabili da un tutore escluso dopo averla ricevuta;
- nel cruscotto delle supplenze i collaboratori del DS vedono se un'assenza è per malattia o
  sciopero;
- chi ritira la correzione di un contenuto di Amministrazione trasparente fa tornare visibile la
  versione precedente;
- il docente di un corso di recupero vede le carenze della sua materia in tutta la scuola;
- una delibera di un anno precedente può autorizzare un atto di quest'anno;
- l'oggetto e il motivo pubblici dell'albo (`docs/decisions.md`, «Da verificare»).

Segnalazioni di vulnerabilità: `SECURITY.md`.
