# FUP-75 — Foglio dei flussi ibridi: colonne comuni della data e di chi firma

- Priorità: P2
- Area: Flussi ibridi (HYB-1)
- Livello: facile
- Chi: —
- File: `packages/db/src/schema/columns.ts`, `apps/api/src/common/paper-records.ts`, `packages/domain/src/paper-or-register.ts`
- Esempio: `paperRecordColumns()`
- Controllo: `drizzle-kit generate` che non trova nulla da generare, poi `pnpm check`
- Fatto quando: Un `paperSheetColumns()` condiviso riunisce la data sul foglio e chi firma, se serve a più di due flussi. Se le colonne dei flussi non coincidono, la scheda si chiude con una voce in `docs/decisions.md` che dice perché resta com'è. Nessuna migrazione che cambi le colonne esistenti.

Aperto da HYB-1 (8/11): domanda aperta nelle note di integrazione.
