# PERS-6 — Recupero dei permessi brevi entro due mesi

- Priorità: P1
- Area: Segreteria
- Livello: difficile
- Chi: —
- File: `packages/domain/src/cover.ts`, `apps/api/src/substitutions/substitutions.service.ts`
- Esempio: la banca delle ore in `apps/api/src/cover/cover.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/cover src/staff-requests`, poi `pnpm check`
- Fatto quando: un test e2e prova che i minuti dovuti di un permesso breve hanno una scadenza a due
  mesi e compaiono come scaduti dopo (anche per le supplenze)
