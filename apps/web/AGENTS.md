# apps/web (L2)

Next.js 16 (App Router), PWA. **Leggi la documentazione inclusa in
`node_modules/next/dist/docs/` prima di usare un'API di Next**: questa versione è più recente di
quanto molti modelli conoscano.

- Legge e scrive **solo tramite l'API** e valida le risposte con gli schemi di
  `@registro/contracts`. Mai import da `db` o `domain` (`pnpm layers` lo blocca).
- Colori solo dalle variabili in `src/app/globals.css` (`docs/ui-design.md`).
- Accessibilità WCAG 2.1 AA: `docs/compliance/agid-accessibilita.md`.
- Testi dell'interfaccia in italiano.
