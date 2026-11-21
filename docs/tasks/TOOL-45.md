# TOOL-45 — «Supplenze»: «Cerca un docente», monte ore e l'orario caricato in testa

- Priorità: P1 (dentro il registro prima: decisione 2026-11-21)
- Area: Strumenti separati › Supplenze
- Modo: entrambi (prima il cruscotto del registro; monte ore e orario caricato solo da solo)
- Livello: media
- Chi: —
- File: `apps/supplenze/src/app/dashboard.tsx`, `apps/supplenze/src/app/setup.tsx` (`SchoolPanel`: riepilogo
  senza la data dell'orario), `apps/supplenze/src/school.ts`, `apps/supplenze/src/day.ts`, il cruscotto del
  registro `apps/web/src/app/(app)/segreteria/supplenze/page.tsx`
- Esempio: nel vecchio strumento, teachers-table: src/app.js (`schedaDocente`, `doveE`, `apri`, `vistaCarica`,
  il `keydown` di Invio) e src/model.js (`giornata`, `cercaDocente`), src/griglia.js (`analizzaNome`), solo il codice
- Controllo: test del dominio `packages/domain/src/cover-day.test.ts` (la giornata di un docente, due plessi),
  test della web sul cruscotto, test di `apps/supplenze`, e2e
  `apps/supplenze/e2e/alone.e2e.ts` da tastiera, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. **Prima dentro il registro** (decisione 2026-11-21): «Cerca un
docente» serve nel cruscotto `/segreteria/supplenze`, con l'orario, i plessi, le disponibilità e le supplenze
del registro; la giornata di un docente è una funzione del dominio che usano tutti e due. Il monte ore e
l'«orario caricato» sono dello strumento da solo (dentro il registro l'orario è quello pubblicato e non si
carica).

Fatto quando:

1. **Cerca un docente** (stessa ricerca di TOOL-41, Invio apre la scheda): la sua giornata ora per ora (classe,
   plesso, «disponibile», supplenze già date), l'avviso quando ha due plessi nello stesso giorno, «Segna assente
   oggi» (nel registro registra l'assenza, TOOL-42) e «Togli dagli assenti» (nel registro la annulla con
   motivo). Prima nel cruscotto del registro, poi nello strumento.
2. Solo da solo: **monte ore** del docente (dalla griglia o dal PDF, TOOL-36 e TOOL-37) nella scheda.
3. Solo da solo, **in testa**: «Orario caricato il … · N docenti», con «Cambia orario» e il ritorno all'orario di prima
   («ripristina») se l'ultimo caricamento era sbagliato.
4. Il fuoco resta dov'era quando la pagina si ridisegna (Invio dopo Invio senza toccare il mouse).
