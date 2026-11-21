# LEZ-13 — «Lezioni»: dispensa, scaletta e foglio delle risposte

- Priorità: P1
- Area: Strumenti separati › Lezioni (app)
- Modo: entrambi
- Livello: facile
- Chi: —
- File: la pagina Stampa in apps/lezioni; la scelta della dispensa e i numeri del foglio in packages/lesson-deck
- Esempio: il foglio stampabile del registro `apps/web/src/components/print-sheet.tsx`; la dispensa di arthistory
  (piano `docs/plans/2026-11-21-lezioni.md` §7)
- Controllo: test (la dispensa non contiene mai note private né pagine; le slide scelte nell'indirizzo; i numeri
  del foglio sono quelli della Regia), `pnpm check`

Dipende da LEZ-2. I telefoni in classe sono vietati: le pause si rispondono su carta.

Fatto quando:

1. **Dispensa**: il testo di studio delle slide scelte nell'indirizzo (`?s=0&s=3`), con titoli e immagini, la
   pagina dei crediti in fondo; mai la regia, il parlato o le pagine; `@media print`.
2. **Scaletta**: titolo, sezione, mossa e minuti di ogni slide, con il totale.
3. **Foglio delle risposte**: numeri con A, B, C da barrare o righe da scrivere, senza le domande (gli studenti
   guardano la LIM); la numerazione è la stessa della Regia (una funzione pura del pacchetto).
