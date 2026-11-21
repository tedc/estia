# TOOL-37 — «Supplenze»: importare la griglia settimanale (Excel, Google Fogli, link)

- Priorità: P2 (solo da solo: decisione 2026-11-21)
- Area: Strumenti separati › Supplenze
- Modo: da solo (dentro il registro l'orario è quello del registro)
- Livello: difficile
- Chi: —
- File: `apps/supplenze/src/school.ts` (`importTimetable`, solo CSV lungo), `apps/supplenze/src/app/setup.tsx`,
  il lettore dei fogli del registro `apps/web/src/lib/spreadsheet.ts` (`importText`: legge solo tabelle lunghe, e
  sta nella web, che gli strumenti non possono importare), `.dependency-cruiser.cjs`
- Esempio: nel vecchio strumento, teachers-table: src/griglia.js (`daGriglia`, `classificaTesto`,
  `analizzaNome`), src/google.js (`urlGoogle`) e src/app.js (`vistaCarica`, `daDati`, `daLink`), solo il codice
- Controllo: test della lettura della griglia su fogli **inventati** (ogni codice di cella, nomi con monte ore),
  test del lettore spostato dove sta adesso e dove va, e2e `apps/supplenze/e2e/alone.e2e.ts`, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Molte scuole tengono l'orario come un foglio con una riga per
docente e una colonna per ora. Oggi ore a disposizione, POT e bar vanno a mano nella lista `disposizione` del
JSON.

**Solo da solo** (decisione 2026-11-21): dentro il registro l'orario è quello pubblicato nel registro e lo
strumento non importa niente; la griglia serve alla scuola che usa «Supplenze» senza il registro. Per questo la
scheda è P2, dopo il lavoro dentro il registro (TOOL-39..TOOL-45).

Fatto quando:

1. Lo strumento legge la **griglia** da `.xlsx` o `.csv`: una riga per docente, celle come «4B», «C 4B»
   (compresenza, TOOL-39), «S 1A» (sostegno), POT, DISP, bar, bus, «*», e il monte ore nel nome («17+1P»).
2. Le ore a disposizione, POT e bar della griglia entrano come disponibilità con i tipi della scuola, non a mano.
3. **Google Fogli per link**: l'indirizzo di un foglio condiviso diventa l'esportazione `.xlsx`/`.csv`; quando
   il browser non lo scarica (`file://`, permessi) lo strumento spiega come fare.
4. Il lettore dei fogli va in un pacchetto che web e strumenti possono usare (per esempio `packages/tool-kit` o
   uno nuovo, registrato in `pnpm layers` e `docs/architecture.md`), senza cambiare cosa fa per la web.
5. Riepilogo prima di sostituire l'orario, come in TOOL-36 punto 3.
