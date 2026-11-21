# TOOL-30 — «Verifica»: le impostazioni del docente e la banca «Da un'altra prova»

- Priorità: P2
- Area: Strumenti separati › Verifica
- Modo: entrambi (dentro il registro le impostazioni e le classi sono del registro)
- Livello: media
- Chi: —
- File: `apps/verifica/src/app/workspace.tsx`, `apps/verifica/src/components/sheet-panel.tsx`
  (`AddExercise`), `packages/test-paper/src/model.ts` (`PaperHeader`, `emptyPaper`), la copia nel browser di
  `packages/tool-kit/src/document.ts`
- Esempio: `tools/verifiche/apps/web/src/components/ImpostazioniPagina.tsx`, `tools/verifiche/apps/web/src/lib/tipi.ts`
  (intestazione predefinita, classi, `programma` con gli argomenti per classe) e
  `tools/verifiche/packages/prove/src/compositore/Banca.tsx`
- Controllo: test di `apps/verifica` (una prova nuova parte dalle impostazioni; un esercizio preso da un'altra
  prova è una copia con id nuovo), e2e, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Va dopo l'archivio (TOOL-48 e TOOL-49 dentro il registro,
TOOL-18 da solo): la banca cerca nelle prove dell'archivio.

**Modo** (decisione 2026-11-21): dentro il registro le classi del docente, le materie e la scuola dell'intestazione
vengono dal registro (non si scrivono a mano), e le impostazioni si salvano con l'archivio del registro (TOOL-48);
da solo stanno nel browser e nel Drive, nello stesso formato dei file. Gli argomenti del programma per classe sono
del docente nei due modi.

Fatto quando:

1. **Impostazioni del docente**: intestazione predefinita (scuola, materia: dal registro quando è dentro),
   impaginazione predefinita, le sue classi (dal registro quando è dentro, a mano da solo) e per ogni classe gli
   argomenti del programma, da spuntare nella prova (i campi di TOOL-18 punto 2).
2. Una prova nuova parte dalle impostazioni; cambiarle non cambia le prove già fatte.
3. **«Da un'altra prova»**: dal menu di inserimento si cercano gli esercizi delle prove dell'archivio (per testo,
   tipo, argomento) e se ne copia uno o più nella prova aperta.
