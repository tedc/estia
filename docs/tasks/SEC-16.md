# SEC-16 — Strumenti esterni: ambiti, revoca, attribuzione

- Priorità: P2
- Area: Integrazioni › Strumenti esterni
- Livello: media
- Chi: —
- File: la guardia `apps/api/src/client-access/client-token.guard.ts`, gli strumenti
  `apps/api/src/client-access/api-clients.service.ts` (`update` righe 77-89), il token
  `apps/api/src/client-access/oauth.service.ts` e `apps/api/src/client-access/oauth.controller.ts`, gli stati
  in `packages/domain/src/client-access.ts` (righe 144-151)
- Esempio: la revoca di un accesso già esistente (`POST /client-grants/:id/revoke`)
- Controllo: e2e dell'API (dopo aver tolto un ambito il token già emesso riceve 403 su quella rotta;
  `POST /oauth/revoke` chiude il token e lascia la riga; il riuso del codice è attribuito al sistema; un
  401 su `/client` ha `WWW-Authenticate`), poi `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, B14, B15, I3, I4).
Se la presidenza toglie un ambito a uno strumento o ne accorcia i token, i token già emessi tengono gli
ambiti e la scadenza di prima, fino a 24 ore. Lo strumento non può revocare il proprio token quando il
docente si scollega. La revoca automatica per riuso del codice è registrata come fatta dal docente.
Gli errori non seguono il formato OAuth e le librerie non li riconoscono.

Fatto quando:

1. La guardia usa l'intersezione tra gli ambiti dell'accesso e quelli attuali dello strumento, e una
   scadenza che tiene conto della durata attuale; la schermata «Strumenti» lo dice.
2. `POST /oauth/revoke` (RFC 7009), con lo stesso limite e lo stesso parser di `/oauth/token`, registra
   `client_grant.revoke` con `details.by = 'client'`.
3. `client_grant.code_reused` e la revoca che segue hanno `actorKind: 'system'`, il docente nei dettagli,
   l'id della richiesta e l'indirizzo.
4. `/oauth/token` risponde con `{error, error_description}` (RFC 6749 §5.2) e i 401 della guardia hanno
   `WWW-Authenticate: Bearer`, tenendo il codice stabile del registro in un campo in più.
