# LEZ-14 — «Lezioni»: il controllo da riga di comando e i comandi per gli agenti

- Priorità: P1
- Area: Strumenti separati › Lezioni (strumenti per agenti)
- Modo: entrambi
- Livello: facile
- Chi: —
- File: uno script nuovo scripts/check-deck.ts in apps/lezioni con il comando nel suo package.json; due comandi
  nuovi in `.opencode/commands/` (lezione-scrivi e lezione-valida); docs/formats/lezioni.md
- Esempio: i comandi di `.opencode/commands/` (`.opencode/commands/check.md`); il validatore di arthistory come
  cancello degli agenti (piano `docs/plans/2026-11-21-lezioni.md` §1 e §9)
- Controllo: test dello script (una presentazione inventata giusta esce con 0, una con un errore di formato
  esce con 1 e dice la riga), `pnpm check`

«Un modello debole scrive una lezione meno brillante, ma non formalmente sbagliata»: serve un controllo
deterministico e il formato scritto nel repository (AGENTS.md §8). Dipende da LEZ-3.

Fatto quando:

1. Lo script legge uno o più file, stampa i risultati di `checkDeck` (ERRORE per «serve per pubblicare» e file
   rotto, AVVISO per i consigli) ed esce con 1 solo sugli errori.
2. «lezione-scrivi»: dato argomento, materia e anno, il modello scrive il file seguendo
   docs/formats/lezioni.md e ripete il controllo finché non ci sono ERRORE; niente caricamento, niente commit.
3. «lezione-valida»: corregge solo le righe ERRORE, senza riscrivere né riordinare.
