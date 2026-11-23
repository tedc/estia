# LEZ-45 — «Lezioni»: le slide ritirate in «Scrivi» si rimettono anche dopo il ricarico

- Priorità: P2
- Area: Strumenti separati › Lezioni (editor)
- Modo: entrambi
- Livello: facile
- Chi: —
- File: `apps/lezioni/src/components/editor/editor.tsx`, `apps/lezioni/src/editor/edit.ts`
- Esempio: `withdrawSlide` e `restoreSlide`; `apps/lezioni/src/regia/session.ts` per una memoria della scheda
- Controllo: l’e2e `apps/lezioni/e2e/scrivi.alone.ts` con un ricarico fra «Ritira» e «Rimettila»; `pnpm check`

Le slide ritirate in «Scrivi» vivono solo nella pagina: ricaricando non si rimettono più (la lezione salvata è giusta, senza di loro). Dentro il registro restano nelle versioni vecchie del cassetto (revisione di LEZ-11, 23/11).

Fatto quando:

1. Le slide ritirate restano nella copia del browser (fuori dal file) finché la pagina della lezione è aperta in questo browser.
