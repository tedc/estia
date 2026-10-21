# PROT-7 — Segnatura nelle registrazioni di protocollo

- Priorità: P1
- Area: Protocollo
- Livello: difficile
- Chi: —
- File: `packages/db/src/schema/schools.ts`, `apps/api/src/protocol/protocol.service.ts`,
  `apps/api/src/protocol/register.ts`
- Esempio: `protocolSegnatura` in `packages/domain/src/protocol.ts` (con il test in
  `packages/domain/src/protocol.test.ts`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/protocol`, poi `pnpm check`
- Fatto quando: un test e2e prova che una registrazione restituisce la segnatura (testo e
  `Segnatura.xml`) con il codice IPA e l'AOO della scuola

La regola della segnatura c'è (PROT-2, decisione del 2026-10-21 in `docs/decisions.md`), ma la
scuola non ha ancora dove scrivere il suo codice IPA, il codice dell'AOO e quello del registro:
servono colonne nuove su `schools` (migrazione, con il `GRANT UPDATE` per la presidenza) e un
endpoint per impostarle. Poi `GET /protocol/:id` (o la risposta della registrazione) aggiunge la
segnatura.
