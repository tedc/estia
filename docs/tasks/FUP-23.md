# FUP-23 — «Collega al registro» e «Manda al registro» nel compositore delle verifiche

- Priorità: P2
- Area: Strumenti esterni (PRV-2)
- Livello: media
- Chi: —
- File: nel repository `tools/verifiche` (sottomodulo in sola lettura da questo repository, regole proprie): la schermata `Correggi.tsx`, poi l'aggiornamento del sottomodulo in `tools/verifiche`
- Esempio: `apps/api/src/client-access/client-api.controller.ts` per le rotte `/client/…` e il flusso OAuth 2 + PKCE
- Controllo: le prove del repository del compositore; qui il `client-access` non cambia, poi `pnpm check` dopo l'aggiornamento del sottomodulo
- Fatto quando: Il compositore si collega al registro con OAuth 2 + PKCE come strumento della scuola e manda i voti proposti con il bottone «Manda al registro». Il docente li conferma in `/strumenti`. Il lavoro si fa nel repository del compositore, non in questo.

Secondo passo di PRV-2, ancora da fare (ultimo commit del sottomodulo: `ab83a76`).
