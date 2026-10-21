# ALBO-4 — Pubblicare un documento già protocollato senza ricaricarlo

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: —
- File: `apps/api/src/albo/albo.service.ts`
- Esempio: l'allegato con l'impronta registrata in `apps/api/src/attachments/owner-access.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/albo`, poi `pnpm check`
- Fatto quando: un test e2e prova che l'atto all'albo usa il file della registrazione di protocollo,
  con la stessa impronta
