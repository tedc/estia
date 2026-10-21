---
description: Aggiunge una schermata alla webapp, sopra un endpoint che esiste già
---
Aggiungi la schermata descritta qui: $ARGUMENTS

Leggi solo `apps/web/AGENTS.md` (e, se c'è, il file della schermata in `docs/design/mockup/`) e segui la ricetta «Aggiungere una schermata»: endpoint e schema
in `packages/contracts`, una schermata simile da copiare, `useLoad` + `toast.run`, voce nella
barra laterale per i ruoli giusti, stati vuoti che dicono cosa fare, WCAG 2.1 AA. Niente logica
nella web: se manca un dato, aggiungi una voce in `docs/gaps.md`. Se la schermata era in
`docs/gaps.md`, spostala tra le chiuse. Chiudi con `pnpm lint`, `pnpm --filter @registro/web
typecheck`, `pnpm --filter @registro/web test` e `pnpm layers`.
