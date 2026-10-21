# PROT-8 — Driver PEC vero (IMAP e SMTP del gestore)

- Priorità: P2
- Area: Protocollo
- Livello: umano
- Chi: — (serve l'umano: un gestore PEC e una casella di prova)
- File: `apps/api/src/protocol/pec-gateway.ts`, `apps/api/src/config.ts`
- Esempio: `FakePecGateway` in `apps/api/src/protocol/pec-gateway.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/protocol`, poi `pnpm check`
- Fatto quando: un driver `PEC_DRIVER=imap` legge la posta in arrivo e invia con le ricevute,
  provato contro un server IMAP/SMTP di prova (per esempio in Docker)

L'interfaccia `PecGateway` e il protocollo dei messaggi ci sono (PROT-3, test in
`apps/api/src/protocol/pec.e2e.test.ts`). Manca il driver per il gestore della scuola: serve
scegliere il gestore e avere una casella di prova, poi è un lavoro da `media`.
