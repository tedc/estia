# TOOL-33 — «Verifica»: i giochi di ripasso (motore, elenco, editor, tabellone a squadre)

Messa da parte dall'umano il 21/11/2026: non è una priorità (decisione 2026-11-21 «Il cassetto del docente»).

- Priorità: P2
- Area: Strumenti separati › Verifica › Giochi
- Modo: entrambi
- Livello: difficile
- Chi: —
- File: un pacchetto o una cartella nuova per i giochi (L0 per le regole, come `packages/test-paper`;
  registrato in `.dependency-cruiser.cjs` e `docs/architecture.md`), le viste in `apps/verifica/src/app/`
- Esempio: `tools/verifiche/packages/giochi/src/regole.ts` e `tools/verifiche/packages/giochi/src/motore.ts`
  (livelli, vite, tempo, domande ricordate), `tools/verifiche/packages/giochi/src/Tabellone.tsx`, gli editor
  `tools/verifiche/packages/giochi/src/editor/EditorMazzo.tsx`, l'elenco
  `tools/verifiche/apps/web/src/components/ElencoGiochi.tsx`, `tools/verifiche/apps/web/src/components/EditorContenuto.tsx`,
  `tools/verifiche/apps/web/src/components/Gioca.tsx` e `tools/verifiche/apps/web/src/lib/dalla-prova.ts`
- Controllo: test delle regole (seme, livelli, vite, tempo), e2e (crea un mazzo, gioca il tabellone da
  tastiera), poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Il vecchio strumento faceva anche i giochi per ripassare in
classe; il nuovo no, e non c'era una scheda. Gli altri tre giochi sono in TOOL-34.

Fatto quando:

1. **Regole dei giochi** pure e testate: livelli di difficoltà, vite, tempo, domande ricordate fra una partita e
   l'altra, mescolamento con un seme.
2. **Contenuti**: mazzi di domande con un editor, un elenco dei giochi del docente, salvati come le prove:
   dentro il registro nell'archivio del registro (TOOL-48, un genere nuovo accanto alla prova), da solo nel
   browser, su file e nel Drive.
3. **Tabellone a squadre** giocabile alla LIM e da tastiera.
4. **«Crea un gioco di ripasso»** da una prova: le domande chiuse della prova diventano un mazzo.
5. Nessun dato degli studenti nei giochi (squadre con nomi scelti in classe, non salvati).
