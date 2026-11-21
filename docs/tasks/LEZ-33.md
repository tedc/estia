# LEZ-33 — «Lezioni»: il racconto, la voce del browser e le pause

- Priorità: P2
- Area: Strumenti separati › Lezioni
- Modo: entrambi
- Livello: media
- Chi: —
- File: la Regia e la proiezione in apps/lezioni; il riduttore src/presenter.ts in packages/lesson-deck
- Esempio: il racconto di arthistory (piano `docs/plans/2026-11-21-lezioni.md` §1): ripasso a voce ed esercitazione su carta
- Controllo: test del riduttore (legge, si ferma sulla pausa, mostra la risposta solo nel ripasso), e2e senza voce, `pnpm check`

«Un video in cui intervengo nelle pause» (il docente di arthistory, 02/10). Dipende da LEZ-10 e LEZ-13.

Fatto quando:

1. La voce del browser legge parlato, o testo di studio, o testo, a pezzi corti; il comando appare solo se il browser ha una voce italiana.
2. Si ferma sulle slide con una pausa: nel **ripasso** la domanda sul muro, la risposta al tasto dopo; nell'**esercitazione** niente voce, «Esercizio N», mai la risposta, il rimando al foglio (LEZ-13).
3. Il modo si cambia dal vivo; la numerazione è quella del foglio.
