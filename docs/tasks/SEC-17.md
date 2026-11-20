# SEC-17 — Configurazione di produzione che fallisce subito

- Priorità: P1
- Area: Sicurezza › Configurazione
- Livello: facile
- Chi: —
- File: la configurazione `apps/api/src/config.ts` (`AUTH_SECRET` righe 13-15, `VIRUS_SCANNER` righe 95-97,
  `PEC_DRIVER` riga 101, `superRefine` righe 135-148), l'antivirus `apps/api/src/storage/virus-scanner.ts`,
  la PEC `apps/api/src/protocol/pec-gateway.ts` e `apps/api/src/protocol/pec.service.ts`, Better Auth
  `apps/api/src/auth/auth.ts`, il salute `apps/api/src/health/health.controller.ts`, `docs/deploy.md`,
  `.env.example`
- Esempio: i rifiuti in produzione già fatti per `PAYMENTS_DRIVER` e `PRESERVATION_DRIVER` nel `superRefine`
- Controllo: casi in `apps/api/src/config.test.ts` (con `NODE_ENV=production` ogni valore sotto è rifiutato,
  tutti gli errori insieme), poi `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, B16, B17, B18, I1,
I2). In produzione l'API parte con l'antivirus di prova (riconosce solo EICAR) se manca una variabile;
accetta `VIRUS_SCANNER=none`; usa una PEC finta che protocolla messaggi mai spediti; accetta
l'`AUTH_SECRET` di esempio e indirizzi `http://`, che tolgono `Secure` al cookie. Il compose di
produzione imposta bene l'antivirus, ma l'installazione con Coolify dipende dalla tabella di
`docs/deploy.md`, che non lo elenca.

Fatto quando:

1. Con `NODE_ENV=production`: `VIRUS_SCANNER` deve essere `clamd` (`none` solo con una rinuncia esplicita
   e documentata); `PEC_DRIVER` ha anche `none`, valore iniziale in produzione, e `fake` è rifiutato;
   con `none` le rotte `/protocol/pec/*` rispondono 503 `pec_unavailable`.
2. Con `NODE_ENV=production`: `PUBLIC_API_URL`, `WEB_ORIGIN` e `S3_ENDPOINT` (se c'è) devono essere
   `https://` e scritti esplicitamente; l'`AUTH_SECRET` di `.env.example` e quelli di test sono rifiutati.
3. Better Auth ha `advanced.useSecureCookies: true` in produzione e `requireIdTokenVerification: true`
   per SPID e CIE.
4. `/health` pubblico risponde solo con lo stato; versione e database dietro un'opzione. `/docs` resta
   pubblico salvo una variabile `DOCS_PUBLIC=false`.
5. La tabella delle variabili in `docs/deploy.md` ha `VIRUS_SCANNER`, `CLAMD_HOST`, `PEC_DRIVER`.

## Stato (20/11, gruppo «session»)

Fatti tutti e cinque i punti (`productionChecks` in `apps/api/src/config.ts`; `DisabledPecGateway`
in `apps/api/src/protocol/pec-gateway.ts`; `useSecureCookies` e `requireIdTokenVerification` in
`apps/api/src/auth/auth.ts`; `HEALTH_DETAILS` e `DOCS_PUBLIC`; tabella in `docs/deploy.md`).
`VIRUS_SCANNER=none` in produzione vuole `VIRUS_SCANNER_WAIVED=true`.
Dalla revisione `DOCS_PUBLIC=false` chiude anche `/%64ocs` e simili: il controllo legge la rotta
trovata da Fastify, che decodifica il percorso.

Test: `apps/api/src/config.test.ts`, `apps/api/src/common/security-headers.e2e.test.ts`.
Resta all'umano: aggiornare le variabili dell'installazione con Coolify (`VIRUS_SCANNER`,
`CLAMD_HOST`, `PEC_DRIVER`, `TRUST_PROXY=1`, `https://` negli indirizzi) prima di questo rilascio,
altrimenti l'API non parte.
