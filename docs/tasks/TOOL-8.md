# TOOL-8 — Aggiornare Next.js oltre la 16.4.2 (avviso di sicurezza)

- Priorità: P1
- Area: Piattaforma › Dipendenze
- Livello: umano
- Chi: — (l'aggiornamento lo decide l'umano)
- File: `apps/web/package.json`, `apps/verifica/package.json`, `apps/supplenze/package.json`,
  `apps/orario/package.json`, `pnpm-lock.yaml`, `apps/orario/playwright.alone.config.ts` (rifà la build se si
  ferma)
- Esempio: l'avviso che `next build` stampa («security vulnerability», `SecurityFatalError`) e il comando che
  suggerisce, `next upgrade --agent=security`
- Controllo: `pnpm build` due volte di fila senza fermarsi, gli e2e della web e dei tre strumenti, poi
  `pnpm check`

Dall'integrazione degli strumenti del 20/11. Con Next 16.4.2 la prima `next build` si ferma spesso
sull'avviso di sicurezza e la seconda passa; le configurazioni degli e2e degli strumenti rifanno la build una
volta. Fatto quando: la versione di Next è una senza avviso, uguale in tutte le app, e le build passano al
primo colpo; la voce in `docs/devlog.md` dice quale versione e perché.
