# ALBO-5 — Scadenza dei dati di Amministrazione trasparente

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/albo/transparency.service.ts`, `packages/domain/src/albo.ts`
- Esempio: lo stato in pubblicazione / archivio in `packages/domain/src/albo.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/albo.test.ts`, poi `pnpm check`
- Fatto quando: un test prova che un contenuto dopo cinque anni passa in archivio e non è più nelle
  pagine pubbliche
