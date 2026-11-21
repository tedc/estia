# TOOL-48 — Registro: il cassetto del docente (prove, lezioni, appunti, mappe), con versioni e ritiro

- Priorità: P1 (dentro il registro prima: decisione 2026-11-21)
- Area: Strumenti separati › Verifica (registro: tabella, API, contratti)
- Modo: dentro il registro
- Livello: difficile
- Chi: —
- File: uno schema nuovo in `packages/db/src/schema/` (con `tenantColumns()` e `cancellationColumns()` di
  `packages/db/src/schema/columns.ts`, esportato da `packages/db/src/schema/index.ts`), la migrazione SQL rivista,
  il test in `packages/db/src/rls.test.ts`, i prefissi nuovi in `packages/domain/src/ids.ts`, i contratti in un file
  nuovo di `packages/contracts/src/`, un modulo nuovo `apps/api/src/<area>/` registrato in
  `apps/api/src/app.module.ts`, il modello della prova `packages/test-paper/src/model.ts` e il file di «Verifica»
  `apps/verifica/src/work.ts` (versione e `migrateWork`)
- Esempio: le ricette `.opencode/commands/nuova-tabella.md` e `.opencode/commands/modulo-api.md`; gli allegati
  `packages/db/src/schema/attachments.ts` (mai cancellati, ritirati con l'annullamento); la prova di una verifica
  `packages/domain/src/assessment-papers.ts` (PRV-1: chi la vede prima della verifica)
- Controllo: test RLS in `packages/db/src/rls.test.ts` (una scuola non vede il cassetto dell'altra, un docente
  non vede quello di un collega), e2e dell'API nel modulo nuovo (crea, versione nuova, elenco con ricerca e cartella,
  duplica, ritira con motivo, `audit_log`), poi `pnpm check`

Dalla decisione 2026-11-21: dentro il registro «Verifica» non salva nel browser, su file o nel Drive, ma nel
registro. Oggi il registro tiene solo la prova allegata a una verifica in agenda (PRV-1); le prove del docente
(quelle in preparazione, i modelli, quelle degli anni passati) non hanno un posto. Questa scheda fa il posto:
tabella e API. Dalla decisione 2026-11-21 «Il cassetto del docente» (LEZ-21) non è solo delle prove: è **il
cassetto del docente**, un archivio solo per docente e per scuola con più generi. Lo strumento che lo usa è
TOOL-49; le immagini TOOL-50; le prove vecchie TOOL-51. L'archivio dello strumento da solo (browser e Drive)
resta TOOL-18.

Fatto quando:

1. **Tabelle** con `school_id` e RLS: l'elemento del cassetto (titolo, cartella, classe e anno di corso
   facoltativi, argomenti, modello sì o no, genere) e le sue **versioni solo in aggiunta** (autore e data per
   ognuna; per `test_paper` il contenuto è il JSON della prova nel formato del file di «Verifica», con la sua
   versione). Salvare fa una versione nuova, non riscrive la precedente.
   **Il genere è un enumerato solo in aggiunta** (regola 5: si aggiunge in fondo, non si rinomina; i client
   tollerano valori sconosciuti). Questa scheda porta `test_paper`; gli altri generi li aggiungono le loro schede,
   in fondo: `lesson_deck` (LEZ-6), `note` (gli appunti del docente, TOOL-56), `concept_map` (la mappa dei
   concetti, LEZ-40), altri più avanti (i giochi di ripasso di TOOL-33 sono messi da parte dal 21/11). Il contenuto
   di una versione si valida con lo zod del suo genere. **Niente appunti sugli studenti**: il cassetto tiene lavoro
   di didattica, nessun campo per uno studente (TOOL-57).
2. **Ritiro, mai cancellazione**: un elemento (una prova, una lezione, …) si ritira con motivo, autore e data
   (`cancellationColumns()`), sparisce dall'elenco e resta leggibile per chi lo ritrova fra i ritirati; nessun
   `DELETE` per l'app. Migrazione rivista e additiva (`docs/rules/database.md`).
3. **Chi vede**: il docente che l'ha scritta. Niente studenti e famiglie, mai: una prova prima di essere data non
   deve uscire. La condivisione con i colleghi non è di questa scheda (va decisa con l'umano: LEZ-29); la
   presidenza non lo legge: una lettura dell'ufficio, se serve, si decide a parte.
4. **API** (rotte della sessione del docente, ogni scrittura in `audit_log`): elenco con ricerca nel titolo,
   filtro per genere, cartella, classe e modello, pagine; apri l'ultima versione o una precedente; crea; versione nuova
   (con il numero della versione su cui si lavorava: se nel frattempo ce n'è una più nuova, rifiuta con un codice
   di errore stabile, niente sovrascrittura silenziosa, come TOOL-17 per il Drive); duplica (una prova nuova con
   la prima versione uguale e un seme nuovo); ritira con motivo.
5. **Collegamento alla verifica in agenda**: da una versione si fa la prova di una verifica (PRV-1) con le regole
   di `packages/domain/src/assessment-papers.ts` (rilascio, chi la legge); la verifica ricorda quale versione è
   stata data, e una versione data non si ritira senza dirlo.
6. Prefissi nuovi degli id in `packages/domain/src/ids.ts` (si aggiungono, non si rinominano) e contratti zod;
   il client generato si rigenera.
