# PROT-2 — Segnatura di protocollo

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `packages/domain/src/protocol.ts`, `apps/api/src/protocol/protocol.service.ts`
- Esempio: `packages/domain/src/protocol.test.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/protocol.test.ts`, poi `pnpm check`
- Fatto quando: un test prova la segnatura con codice IPA, AOO e metadati delle Linee guida AgID
  (fonte in `docs/decisions.md`)
