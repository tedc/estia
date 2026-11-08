# UI-2 — Cambiare classe senza uscire dalla sezione del registro

- Priorità: P1
- Area: Schermate della webapp
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)/classi/[id]/layout.tsx` (intestazione della classe)
- Esempio: `SelectField` di `apps/web/src/components/fields.tsx`; `myClasses` di `useSession()`
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck && pnpm layers`, gli e2e del registro, poi `pnpm check`
- Fatto quando: nell'intestazione di ogni pagina della classe (Giornata, Voti, Agenda, Note, Ore,
  Studenti, Orario, Scrutinio) il nome della classe è un selettore delle classi del docente (tutte
  per la segreteria): scegliendo un'altra classe si resta nella stessa sezione e, se c'è, sulla
  stessa data o ora (`?ora=`); da tastiera si apre e si sceglie; con ⌘K «4B agenda» porta lì;
  nessun errore di axe

Richiesta dell'umano del 27/10: dall'agenda di una classe non si passa all'agenda di un'altra
senza tornare a «Le mie classi».

Stato (28/10): provato a mano in sviluppo (dall'agenda della 4ª B all'agenda della 5ª A, con una
5ª A creata nei dati di prova). Codice fatto (`apps/web/src/components/class-switcher.tsx`, accanto al titolo nella
testata della classe; la palette ⌘K aveva già «Agenda della 4ª B», «Voti della 4ª B»). **Manca l'e2e**: la scuola di prova degli e2e ha una sola classe, quindi il selettore non compare; aggiungere
una seconda classe al docente in `apps/web/e2e/demo-school.ts` e un e2e che dall'agenda di una classe
passi all'agenda dell'altra, con axe. Poi si chiude la scheda.

Fatto il 8/11: seconda classe (5ª A) del docente nella scuola di prova, e2e `apps/web/e2e/class-switcher.e2e.ts`
(da tastiera, `?ora=` mantenuta, ⌘K «5A agenda», axe); la palette trova le classi anche col nome corto («4B»).
