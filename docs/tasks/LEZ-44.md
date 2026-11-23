# LEZ-44 — «Lezioni» dentro il registro: Regia e Stampa aprono la lezione del cassetto

- Priorità: P1
- Area: Strumenti separati › Lezioni (app)
- Modo: dentro il registro
- Livello: media
- Chi: —
- File: `apps/lezioni/src/app/regia/regia-page.tsx`, `apps/lezioni/src/components/print/stampa.tsx`, `apps/lezioni/src/drawer/drawer.ts`, `apps/lezioni/src/components/drawer/deck-list.tsx`
- Esempio: `?d=scrivi` (la copia del browser di «Scrivi», `apps/lezioni/src/editor/browser-deck.ts`) e `sessionDecks().open`
- Controllo: e2e dentro il registro (`apps/lezioni/e2e/inside.e2e.ts`, sessione finta): «In Regia» e «Stampa» dall’elenco aprono l’ultima versione; `pnpm check`

Con LEZ-7 la Regia e la Stampa dentro il registro aprono la lezione di «Scrivi» dalla copia del browser (`?d=scrivi`), non dal cassetto. In aula il docente vuole aprire una lezione salvata dall’elenco, anche su un altro computer.

Fatto quando:

1. Ogni riga di «Le tue lezioni» ha «In Regia» e «Stampa»; la Regia e la Stampa leggono `?id=<dwi_…>` (e `&v=<versione>`) con la sessione.
2. Da solo tutto come prima.
