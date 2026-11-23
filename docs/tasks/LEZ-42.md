# LEZ-42 — «Lezioni»: la risposta della pausa nel messaggio al muro prima dello svelamento

- Priorità: P2
- Area: Strumenti separati › Lezioni (decisione)
- Modo: entrambi
- Livello: umano
- Chi: — (serve una decisione dell’umano)
- File: `packages/lesson-deck/src/project.ts`, `apps/lezioni/src/canvas/wall.ts`; `docs/decisions.md`
- Esempio: la decisione 2026-11-23 «Lezioni: la tela e la pausa sul muro»
- Controllo: la decisione in `docs/decisions.md`; se si toglie, un test che il messaggio non porta `answer` e `correct` prima di `pause: answer`

Il muro disegna la risposta di una pausa solo quando la Regia la svela, ma il messaggio del canale porta `answer` e `correct` da subito, come in arthistory: chi apre gli strumenti del browser sul muro li legge (revisione di LEZ-8…LEZ-13, 23/11). Toglierli vuol dire una proiezione diversa per fase della pausa.

Fatto quando:

1. L’umano ha scelto, e la scelta è una voce datata in `docs/decisions.md`.
