# TOOL-45 — «Supplenze»: «Cerca un docente», monte ore e l'orario caricato in testa

- Priorità: P2
- Area: Strumenti separati › Supplenze
- Livello: media
- Chi: —
- File: `apps/supplenze/src/app/dashboard.tsx`, `apps/supplenze/src/app/setup.tsx` (`SchoolPanel`: riepilogo
  senza la data dell'orario), `apps/supplenze/src/school.ts`, `apps/supplenze/src/day.ts`, il cruscotto del
  registro `apps/web/src/app/(app)/segreteria/supplenze/page.tsx`
- Esempio: nel vecchio strumento, teachers-table: src/app.js (`schedaDocente`, `doveE`, `apri`, `vistaCarica`,
  il `keydown` di Invio) e src/model.js (`giornata`, `cercaDocente`), src/griglia.js (`analizzaNome`), solo il codice
- Controllo: test di `apps/supplenze` (la giornata di un docente, due plessi), e2e
  `apps/supplenze/e2e/alone.e2e.ts` da tastiera, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11.

Fatto quando:

1. **Cerca un docente** (stessa ricerca di TOOL-41, Invio apre la scheda): la sua giornata ora per ora (classe,
   plesso, «disponibile», supplenze già date), l'avviso quando ha due plessi nello stesso giorno, «Segna assente
   oggi» e «Togli dagli assenti». Anche nel cruscotto del registro.
2. **Monte ore** del docente (dalla griglia o dal PDF, TOOL-36 e TOOL-37) nella scheda.
3. **In testa**: «Orario caricato il … · N docenti», con «Cambia orario» e il ritorno all'orario di prima
   («ripristina») se l'ultimo caricamento era sbagliato.
4. Il fuoco resta dov'era quando la pagina si ridisegna (Invio dopo Invio senza toccare il mouse).
