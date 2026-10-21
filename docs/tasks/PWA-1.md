# PWA-1 — Icone PNG 192/512 per l'installazione

- Priorità: P1
- Area: Delibere
- Livello: facile
- Chi: OpenCode, 2026-10-22
- File: `apps/web/public`, `apps/web/src/app/manifest.ts`
- Esempio: `apps/web/public/icon.svg`
- Controllo: `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: il manifest elenca le PNG 192 e 512 (anche `maskable`) e Chrome propone
  l'installazione
