# ORD-1 — Decidere dove sta l'ordine di scuola e come cambia l'unicità delle classi

- Priorità: P0
- Area: Struttura › Ordini di scuola
- Livello: umano
- Chi: —
- File: la classe `class_groups` in `packages/db/src/schema/structure.ts` (vincolo `level between 1 and 5`,
  unicità su scuola, anno, `level`, `section`), le regole delle migrazioni in `docs/rules/database.md`,
  le decisioni in `docs/decisions.md`, il piano `docs/plans/2026-11-20-tutti-gli-ordini.md`
- Esempio: le voci datate di `docs/decisions.md`
- Controllo: una voce datata in `docs/decisions.md` con le scelte qui sotto; nessun codice

Deciso dall'umano il 20/11: «non va bene, va fatto per tutto». Il registro deve servire infanzia,
primaria, secondaria di primo grado, secondaria di secondo grado, CPIA e istituti comprensivi e
omnicomprensivi. Oggi il codice non sa che cos'è un ordine di scuola. In un comprensivo la «1 A» della
primaria e la «1 A» della media vanno in conflitto sul vincolo di unicità delle classi.

Fatto quando:

1. È scelto **dove si scrive l'ordine**: sulla classe (proposta), sull'indirizzo, sul plesso, o sulla
   classe con il plesso come valore iniziale.
2. È scelto il **vocabolario degli ordini** (proposta: infanzia, primaria, secondaria_primo_grado,
   secondaria_secondo_grado, cpia_alfabetizzazione, cpia_primo_livello, adulti_secondo_livello), solo in
   aggiunta come ogni enumerato.
3. È deciso il **cambio dell'unicità** delle classi (aggiungere l'ordine alla chiave). Non è una
   migrazione solo additiva: serve il sì dell'umano, con il SQL rivisto, come chiede
   `docs/rules/database.md`.
4. È deciso come si rappresentano le **sezioni miste dell'infanzia** (3, 4 e 5 anni insieme) e i
   **periodi didattici del CPIA** (un `level` per periodo, oppure un campo a parte).
5. È deciso il **valore per i dati di oggi**: tutte le classi esistenti diventano secondaria di secondo
   grado.
