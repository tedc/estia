# WEB-9 — Personale: assenze, ore scoperte, sportello e ruoli

- Priorità: P1
- Area: Interfaccia web
- Livello: facile
- Chi: —
- File: pagine nuove in `apps/web/src/app`, `apps/web/src/components/shell.tsx`
- Esempio: `apps/web/src/app/(app)/segreteria`
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: la vicepresidenza copre un'ora scoperta, un docente chiede un permesso e il DS lo
  decide, i ruoli nuovi hanno etichette e menu dalle capacità; provato in un browser
