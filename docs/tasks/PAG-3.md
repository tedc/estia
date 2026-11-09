# PAG-3 — Avviso stampabile con QR code e ricevuta

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: —
- File: `apps/api/src/payments/payments.service.ts`, `apps/api/src/payments/payments.controller.ts`
- Esempio: `apps/api/src/payments/payments.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payments`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/payments/pag-3.e2e.test.ts` (`// TASK PAG-3`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/payments/payments.e2e.test.ts` (`role_required`, `not_your_student`, `payments_not_visible`)

Il formato dell'avviso e del QR code segue le specifiche pagoPA («Avviso di pagamento»): fonte in `docs/decisions.md`.

**Serve una migrazione (2026-10-21).** Il QR code dell'avviso pagoPA contiene il codice fiscale dell'ente creditore (`PAGOPA|002|codice avviso|codice fiscale ente|importo`), che la scuola non ha ancora: serve una colonna su `schools` (con il `GRANT UPDATE`). Serviranno anche le librerie per PDF e QR (decisione da prendere). Per questo il livello è salito a `difficile`.

**Fatto il 8/11:** avviso pagoPA stampabile `GET /payment-notices/:id/document` (PDF A4 da stampare o conservare, `?format=json` per l'app) con ente creditore, destinatario, importo, scadenza, codice avviso e codice QR `PAGOPA|002|…` (codificatore QR puro in `packages/domain/src/qr-code.ts`, provato con un lettore vero), ricevuta `GET /payment-notices/:id/receipt` (PDF e JSON); la scuola come ente creditore in `GET`/`POST /school/payment-settings` (DSGA e dirigente, blocco «La scuola sull’avviso pagoPA» in `/segreteria/pagamenti`); la famiglia apre l'avviso con il QR e scarica PDF e ricevuta da `/famiglia/[sid]/pagamenti`. Serve la migrazione delle quattro colonne di `schools` (vedi le note d'integrazione del ramo card/pag-3).
