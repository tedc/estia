# LEZ-38 — «Lezioni»: un PDF o una presentazione in bozza di lezione

- Priorità: P2
- Area: Strumenti separati › Lezioni
- Modo: dentro il registro
- Livello: difficile
- Chi: —
- File: l'estrattore di TOOL-55; packages/lesson-deck
- Esempio: `docs/tasks/TOOL-55.md` (lo stesso estrattore fa la bozza di prova e quella di lezione)
- Controllo: test con un PDF e un PPTX inventati (titoli e testi passano alle slide; niente note inventate), `pnpm check`

Un estrattore solo per tutti e due i casi. Aspetta TOOL-55.

Fatto quando:

1. Da un PDF o un PPTX caricato nella Didattica, una bozza di presentazione: una slide per pagina, titolo e testo, le immagini come allegati senza base finché il docente non la dice.
2. La bozza si apre nell'editor (LEZ-11) con «Da sistemare» pieno; niente si salva senza la conferma.
