# WEB-1 — Cruscotto del docente

- Priorità: P1
- Area: Interfaccia web
- Livello: facile
- Chi: —
- File: `apps/web/src/app/page.tsx`, `apps/web/src/components/shell.tsx`
- Esempio: `apps/web/src/app/(app)/segreteria`
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: il docente vede ore da firmare, giustificazioni e studenti a rischio da
  `GET /me/today`, provato in un browser senza errori in console e solo con la tastiera
