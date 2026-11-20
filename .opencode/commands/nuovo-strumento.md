---
description: Riempie uno strumento separato (verifica, supplenze, orario) sul modello di apps/orario
---
Lavora sullo strumento descritto qui: $ARGUMENTS

1. Leggi `docs/architecture.md` › «Strumenti separati», `packages/tool-kit/AGENTS.md` e
   l'`AGENTS.md` dello strumento (`apps/orario/AGENTS.md` è il modello).
2. Il lavoro dello strumento va in `apps/<strumento>/src/app/workspace.tsx`, dentro `ToolWorkspace`: salvataggio,
   collegamento e avviso sono già lì. Il formato del file è in `apps/<strumento>/src/tool.ts`: se cambia, alza
   `version` e scrivi `migrate`.
3. Le regole vanno in un pacchetto puro (`packages/domain` o quello delle prove), mai nell'app;
   i dati del registro solo con le rotte `/client/…` e il permesso dello strumento
   (`TOOL_SCOPES`). Niente scelte della scuola fisse; ogni risultato si stampa.
4. Aspetto in `apps/<strumento>/src/app/theme.css` (variabili del tema), controlli da `@registro/ui`.
5. Test in `src/*.test.tsx`; se tocchi il collegamento, l'e2e di `apps/orario/e2e/`.
6. Chiudi con `pnpm check` e `pnpm --filter @registro/<strumento> build`.
