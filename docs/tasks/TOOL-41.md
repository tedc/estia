# TOOL-41 — «Supplenze»: l'assente in due tasti, e solo i nomi del plesso

- Priorità: P1
- Area: Strumenti separati › Supplenze
- Modo: entrambi (prima il cruscotto del registro, poi lo strumento)
- Livello: media
- Chi: —
- File: `apps/supplenze/src/app/dashboard.tsx` (`AbsencesBar`, riga 394: il docente da tutta la lista, riga 465;
  la classe fuori da tutte le classi, riga 510), `apps/supplenze/src/work.ts` (`setAbsence`), il cruscotto del
  registro `apps/web/src/app/(app)/segreteria/supplenze/page.tsx` («Chi è assente», tutti i docenti)
- Esempio: nel vecchio strumento, teachers-table: src/app.js (`#cerca` con `keydown`, `vistaGiorno` con
  `docentiDelPlesso`, `moduloEvento` con `nelPlesso`) e src/model.js (`cercaDocente`, `normalizza`), solo il codice
- Controllo: test di `apps/supplenze` (ricerca senza accenti e apostrofi, filtro per plesso), e2e
  `apps/supplenze/e2e/alone.e2e.ts` solo da tastiera, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Al mattino le assenze arrivano per telefono una dietro l'altra:
nel vecchio si scrivevano le prime lettere del cognome e Invio. **Prima dentro il registro** (decisione
2026-11-21): la ricerca e il filtro per plesso vanno nel cruscotto `/segreteria/supplenze`, dove segnare
l'assente registra l'assenza (TOOL-42); poi la stessa ricerca nello strumento da solo, dove l'assente resta nel
lavoro dello strumento. La ricerca senza accenti è una funzione pura che usano tutti e due.

Fatto quando:

1. **Assente veloce**, nel cruscotto del registro (con TOOL-42) e nello strumento: si scrivono le prime lettere del cognome (senza badare ad accenti e apostrofi: «dangelo»
   trova «D'Angelo»), Invio segna il docente assente tutto il giorno, il docente compare come etichetta con la
   ✕ per toglierlo; le ore si cambiano dopo. Il fuoco resta nel campo per il prossimo.
2. Nel cruscotto del registro, con un plesso scelto, «Chi è assente» e la classe fuori elencano **solo i docenti e
   le classi del plesso** (era un errore segnalato dalla scuola nel vecchio strumento), con «tutti i plessi» a un
   tocco; i plessi e i docenti sono quelli del registro.
3. Lo stesso filtro per plesso nello strumento (scelta dell'assente e della classe fuori).
4. Accessibile: la ricerca è una combobox di React Aria, i risultati letti dal lettore di schermo.
