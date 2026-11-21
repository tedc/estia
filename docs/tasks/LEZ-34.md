# LEZ-34 — «Lezioni»: i tre giochi sulla slide (due carte, linea del tempo, punti)

Messa da parte dall'umano il 21/11/2026: non è una priorità (decisione 2026-11-21 «Il cassetto del docente»).

- Priorità: P2
- Area: Strumenti separati › Lezioni
- Modo: entrambi
- Livello: media
- Chi: —
- File: il modello in packages/lesson-deck; la tela e la Regia in apps/lezioni
- Esempio: i giochi di arthistory (piano `docs/plans/2026-11-21-lezioni.md` §4 e §11); i giochi di ripasso a parte sono di `docs/tasks/TOOL-33.md`
- Controllo: test del riduttore (scopri, scopri tutto, voti per alzata di mano), e2e con `expectAccessible`, `pnpm check`

«Chi aveva ragione lo dice l'opera, non il docente». Solo i giochi che fanno parte di una slide; mazzi e tabellone sono di TOOL-33. Dipende da LEZ-8 e LEZ-5.

Fatto quando:

1. Due carte (sempre due, con il voto per alzata di mano facoltativo), linea del tempo (2–8 tappe, la prima già scoperta), punti sull'immagine (1–8).
2. I toni delle carte portano parole, non solo colori; movimento ridotto rispettato; lo stato vive nella Regia.
3. L'editor (LEZ-11) li scrive e `checkDeck` li controlla.
