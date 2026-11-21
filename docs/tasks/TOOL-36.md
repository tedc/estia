# TOOL-36 — «Supplenze»: importare l'orario dei docenti in PDF di Spaggiari

- Priorità: P2 (solo da solo: decisione 2026-11-21)
- Area: Strumenti separati › Supplenze
- Modo: da solo (dentro il registro l'orario è quello del registro)
- Livello: difficile
- Chi: —
- File: `apps/supplenze/src/school.ts` (`importTimetable` legge solo il CSV lungo),
  `apps/supplenze/src/app/setup.tsx` (`PickFile` con `accept=".csv,text/csv,text/plain"`, riga 113), un lettore
  nuovo in `apps/supplenze/src/` con i suoi test
- Esempio: nel vecchio strumento, teachers-table: src/pdf.js (`daPdf`, `leggiPagine`), src/app.js
  (`orarioDaPdf`, `caricaPdfjs`), scripts/estrai_orario.py e scripts/aggiorna-orario.sh (non sono file di questo
  repository: si leggono in `~/Sites/teachers-table`, **solo il codice**)
- Controllo: test del lettore su PDF **inventati** generati nei test (una pagina per docente, tutti i segni), e2e
  `apps/supplenze/e2e/alone.e2e.ts` che carica un PDF e mostra il cruscotto, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Le scuole con Spaggiari hanno l'orario dei docenti come PDF
(una griglia per docente, LUN-VEN per ore): il vecchio strumento lo leggeva così com'è, il nuovo vuole un CSV
che nessuno ha. Il lavoro vicino di ORA-7 riguarda le esportazioni CSV ed Excel per il generatore, non questo
PDF. **Mai copiare dati da teachers-table**: contiene un orario vero (cifrato); test e esempi solo inventati.

**Solo da solo** (decisione 2026-11-21): dentro il registro l'orario è quello pubblicato nel registro e lo
strumento non importa niente; il PDF di Spaggiari serve alla scuola che usa «Supplenze» senza il registro. Per questo la
scheda è P2, dopo il lavoro dentro il registro (TOOL-39..TOOL-45).

Fatto quando:

1. «Carica l'orario» accetta il PDF dell'orario dei docenti di Spaggiari e lo legge nel browser (pdf.js o
   simile caricato solo a richiesta; la libreria scritta in `docs/decisions.md`), senza mandarlo a nessun
   servizio.
2. Si leggono i segni del vecchio: classe per cella, colori = compresenza (TOOL-39), autobus = trasferimento,
   tazzina = bar, POT, «*» = due plessi, il monte ore (TOOL-45).
3. Prima di sostituire l'orario lo strumento mostra un riepilogo (docenti, ore, celle non capite) e lascia
   annullare; le celle che non capisce non spariscono, sono elencate.
4. Il lettore è una funzione pura sul testo estratto, testata senza il PDF vero.
