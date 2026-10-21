# ALBO-1 — Albo per i siti delle scuole (CORS o pagina pubblica)

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/albo/public.controller.ts`, `apps/api/src/main.ts`
- Esempio: `apps/api/src/albo/albo.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/albo`, poi `pnpm check`
- Fatto quando: decisione in `docs/decisions.md` e un test che prova la rotta pubblica leggibile dal
  sito della scuola
