# AUTH-4 — Adesione SPID e federazione CIE

- Priorità: P1
- Area: Accesso e identità
- Livello: umano
- Chi: — (serve l'umano)
- File: fuori dal codice; esito in `docs/auth.md`
- Esempio: —
- Controllo: —
- Fatto quando: c'è un accordo con AgID o un aggregatore e la richiesta di federazione CIE, e
  `docs/auth.md` dice quale

## Passi (da verificare con il DS, il DPO e le fonti aggiornate di AgID e del Ministero dell'Interno)

1. **Chi aderisce.** Il service provider SPID è la scuola (una PA: adesione gratuita) o un
   soggetto aggregatore che la rappresenta; per un registro usato da tante scuole la strada tipica
   è l'aggregatore. Decisione dell'umano con il DS e il DPO.
2. **Il server.** In produzione gira solo iam-proxy-italia (SATOSA, il suo database, nginx), senza
   IdP di prova né validatore; il registro lo vede come provider OIDC (`docs/auth.md`).
3. **Metadati SAML** del proxy, firmati con il certificato di chi aderisce; controllati con
   `spid-sp-test` (Developers Italia, Python, leggero) e poi con il validatore AgID.
4. **Adesione AgID**: invio dei metadati e convenzione (o accordo con l'aggregatore).
5. **CIE**: richiesta di federazione al Ministero dell'Interno, procedura separata.
6. Nel `.env` di produzione: `SPID_OIDC_*` e `CIE_OIDC_*` del proxy. Il lato OIDC del registro è
   già provato dai test (`apps/api/src/auth/spid-sign-in.e2e.test.ts`).
