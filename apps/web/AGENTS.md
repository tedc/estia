# apps/web (L2)

Next.js 16 (App Router), PWA. **Leggi la documentazione inclusa in
`node_modules/next/dist/docs/` prima di usare un'API di Next**: questa versione è più recente di
quanto molti modelli conoscano.

- Legge e scrive **solo tramite l'API** e valida le risposte con gli schemi di
  `@registro/contracts`. Mai import da `db` o `domain` (`pnpm layers` lo blocca).
- Colori solo dalle variabili in `src/app/globals.css` (`docs/ui-design.md`).
- Accessibilità WCAG 2.1 AA: `docs/compliance/agid-accessibilita.md`.
- Testi dell'interfaccia in italiano.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
