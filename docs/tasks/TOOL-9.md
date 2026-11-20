# TOOL-9 — `GET /client/me` e il registro delle azioni: una riga per ogni apertura?

- Priorità: P2
- Area: Strumenti separati › Accesso (PRV-2)
- Livello: media
- Chi: —
- File: `apps/api/src/client-access/client-api.service.ts` (azione `client.me`), il registro delle azioni
  `apps/api/src/common/actions.ts`, `docs/rules/privacy-ai.md`
- Esempio: le altre letture dello strumento, che finiscono in `audit_log` con `clientId` e `grantId`
- Controllo: e2e `apps/api/src/client-access/prv-2.e2e.test.ts`, poi `pnpm check`

Dall'integrazione degli strumenti del 20/11. Gli strumenti chiamano `GET /client/me` a ogni apertura della
pagina e il registro scrive ogni volta una riga `client.me` in `audit_log`: righe che non dicono niente di nuovo
(chi e quali permessi sono già nel consenso) e crescono con l'uso.

Fatto quando: si sceglie (e si scrive in `docs/decisions.md`) fra tenere ogni chiamata, una riga al giorno per
accesso, o nessuna riga perché `client_grants.last_used_at` basta; l'API e il test seguono la scelta. Le letture
di dati della scuola restano tutte registrate.
