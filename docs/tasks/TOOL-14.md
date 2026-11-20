# TOOL-14 — Gli strumenti importano il dominio senza percorsi interni

- Priorità: P2
- Area: Strumenti separati › Piattaforma
- Livello: media
- Chi: —
- File: `packages/domain/package.json`, `packages/domain/src/index.ts`, le importazioni
  `@registro/domain/src/…` di `apps/orario/src/` e `apps/supplenze/src/`, `.dependency-cruiser.cjs`, lo stile
  `Segmented` in `apps/verifica/src/app/verifica.css` e `packages/ui/src/styles/blocks.css`
- Esempio: l'indice del dominio, che porta `node:crypto` e per questo non va nel browser
- Controllo: `pnpm build` dei tre strumenti, `pnpm layers`, poi `pnpm check`

Dall'integrazione degli strumenti del 20/11, due pulizie:

1. Gli strumenti importano file del dominio per percorso (`@registro/domain/src/cover-day`), perché l'indice
   porta `node:crypto`. Se uno di quei file comincia a importare `node:*`, la build dello strumento si rompe.
   Fatto quando: il dominio ha un punto d'ingresso per il browser (per esempio `@registro/domain/browser` negli
   `exports`, senza `node:*`) e una regola di `pnpm layers` lo controlla.
2. `Segmented` di `packages/ui` non ha stile nel pacchetto (le sue classi `.tabs` sono nella web e copiate in
   `apps/verifica`): lo stile passa in `blocks.css` e la web e «Verifica» lo usano da lì, con lo stesso aspetto.
