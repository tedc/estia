# TOOL-16 — «Verifica»: con «Solo le lettere» la fila B e la semplificata spostano le lettere

- Priorità: P0 (correzione sbagliata: il voto non torna)
- Area: Strumenti separati › Verifica
- Modo: entrambi (regola della prova, uguale nei due modi)
- Livello: media
- Chi: —
- File: `packages/test-paper/src/versions.ts` (`versionChoice`, righe 98-116), il foglio
  `apps/verifica/src/components/sheet.tsx` (riga 183), la correzione `packages/test-paper/src/correction.ts`
  (`countRight`, righe 70-75), i test `packages/test-paper/src/test-paper.test.ts` (`describe('versions')`)
- Esempio: il vecchio strumento, `tools/verifiche/packages/prove/src/regole.ts` righe 184-187 (il commento di
  `soloLettere`), 918 (`senzaTolti` non toglie le opzioni) e 1037 (`filaB` non le mescola)
- Controllo: test di `packages/test-paper` (fila A, fila B, semplificata, tutte e due, con `lettersOnly`), poi
  `pnpm check`

Trovata dal confronto con il vecchio strumento del 21/11. Con «Solo le lettere» (`lettersOnly`) il foglio stampa
solo A, B, C…: le opzioni sono sulla figura, alla LIM o lette ad alta voce, nell'ordine del docente.
`versionChoice` però non legge `lettersOnly`: in fila B mescola gli indici (`shuffledApart`, riga 105) e nella
semplificata li taglia a `SIMPLIFIED_OPTIONS` (righe 106-111). Il foglio stampa le lettere della lista mescolata
o tagliata, e `correct` punta alla posizione stampata: la chiave della fila B dice «C» dove sulla lavagna la
risposta giusta è «A», e `countRight` corregge con quella chiave. Con la semplificata la figura ha quattro
immagini e il foglio tre lettere, rinumerate. Il vecchio strumento non le spostava mai.

Fatto quando:

1. Con `lettersOnly` `versionChoice` tiene tutte le opzioni nell'ordine del docente in ogni versione (niente
   mescolamento, niente taglio), e `correct` resta quello del docente.
2. Un'opzione vuota non sparisce dalle lettere quando `lettersOnly` è acceso (oggi `filter` sul testo vuoto
   toglierebbe una lettera della figura): la lettera resta, il testo può essere vuoto.
3. Test: fila B e semplificata con `lettersOnly` danno le stesse lettere e la stessa chiave della fila A; una
   correzione su fila B con la risposta della lavagna prende i punti.
4. L'editor (`apps/verifica/src/components/exercise-panel.tsx`, la casella «Solo le lettere») dice che con le
   lettere la fila B e la semplificata non cambiano quell'esercizio.
