# TOOL-47 — «Supplenze» in più persone senza il registro: un calendario condiviso?

- Priorità: P2 (solo da solo: decisione 2026-11-21)
- Area: Strumenti separati › Supplenze
- Modo: da solo (dentro il registro si lavora in più persone nel registro)
- Livello: umano
- Chi: — (serve una decisione dell'umano)
- File: il Drive di `packages/tool-kit/src/google-drive.ts` (un file per persona), `apps/supplenze/src/app/register-cover.ts`
  (collegato: solo lettura con `GET /client/cover`), `docs/plans/2026-11-18-strumenti-separati.md`
- Esempio: nel vecchio strumento, teachers-table: apps-script/Codice.gs (Apps Script sui fogli «Calendario» e
  «Orario»), src/calendario.js e src/app.js (`avvioGoogle`, `rileggi`, `cambia`, `avvisi`, `visibilitychange`,
  `orarioDelFoglio`), solo il codice
- Controllo: la decisione in `docs/decisions.md`

Dal confronto con il vecchio strumento del 21/11. Nel vecchio, vicepreside e collaboratori su PC diversi
vedevano le stesse assenze e lo stesso orario: un foglio Google condiviso con un Apps Script, «Aggiorna orario»
lo scriveva per tutti, la pagina rileggeva quando si tornava sulla scheda, le modifiche si fermavano se il foglio
non rispondeva («Riprova») e si annullavano se il salvataggio falliva. Il nuovo da solo ha un file per persona;
collegato legge il registro e non scrive (le proposte sono TOOL-5); il Drive non è mai stato provato con un
client vero (TOOL-15); la sovrascrittura silenziosa è TOOL-17.

**Solo da solo** (decisione 2026-11-21): dentro il registro più persone lavorano già sugli stessi dati, quelli
del registro (il cruscotto `/segreteria/supplenze`, con le assenze di TOOL-42). La scelta (a) qui sotto è
quindi la strada della scuola che ha il registro; la domanda resta per la scuola che usa «Supplenze» da sola.

Da decidere: (a) il lavoro in più persone si fa solo collegati al registro (TOOL-5 più le assenze scritte nel
registro, TOOL-42), e da soli si resta in una persona; (b) un file condiviso nel Drive (`drive.file` vede solo i
file aperti con lo strumento: va scelto il permesso), con rilettura al ritorno sulla scheda e il controllo di
TOOL-17; (c) un foglio Google come il vecchio (Apps Script della scuola). Le scelte (b) e (c) mettono nomi di
docenti in un servizio esterno: va scritto nella pagina della privacy.

Fatto quando: la scelta è in `docs/decisions.md` e, se serve, c'è una scheda per farla.
