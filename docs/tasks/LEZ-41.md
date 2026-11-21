# LEZ-41 — «Lezioni»: l'AI propone le pause e il parlato

- Priorità: P2
- Area: Strumenti separati › Lezioni
- Modo: dentro il registro
- Livello: difficile
- Chi: —
- File: il punto unico dell'AI del registro; il modulo della presentazione dell'API (LEZ-6)
- Esempio: `docs/rules/privacy-ai.md`; `docs/tasks/DOC-21.md` (una bozza dall'AI senza nomi)
- Controllo: e2e con il modello simulato (spenta per iniziale; la proposta non salva niente; la conferma fa una versione con `actorKind: 'agent'`), `pnpm check`

L'AI propone, la persona decide (AGENTS.md §3.4). Le presentazioni non portano dati di studenti.

Fatto quando:

1. Pause dal testo di studio: il **codice** sceglie le slide (sezioni di contenuto senza gioco) e i tipi (due chiuse, poi una aperta), il modello scrive domanda, opzioni e risposta; l'uscita si valida.
2. Una bozza del parlato da una slide.
3. Spenta per iniziale; fornitore dichiarato; l'anteprima e la conferma fanno una versione con `actorKind: 'agent'`.
