# SEC-25 — Il codice fiscale scritto da una scuola vale nelle altre

- Priorità: P1
- Area: Sicurezza › Identità
- Livello: umano
- Chi: —
- File: `findOrCreateUser`, `bindTaxCode` e `setMemberTaxCode` in `apps/api/src/people/people.service.ts`,
  `matchIdentity` in `apps/api/src/auth/identity.ts`, gli inviti `apps/api/src/invitations/invitations.ts`,
  `docs/auth.md` › SPID e CIE, `docs/decisions.md` (21/11, «Codice fiscale e account già esistenti»)
- Esempio: l'invito che la persona accetta da `GET /me/invitations` (SEC-8)
- Controllo: e2e dell'API (`apps/api/src/people/admin-password.e2e.test.ts`,
  `apps/api/src/invitations/sec-8.e2e.test.ts`, `apps/api/src/auth/spid-sign-in.e2e.test.ts`), poi `pnpm check`

Dall'integrazione dei gruppi di sicurezza del 20-21/11 (SEC-1 «Resta aperto», SEC-8). Il codice fiscale
è la chiave di SPID e CIE. Lo scrive la segreteria di una scuola che è l'unica della persona; quando
un'altra scuola aggiunge poi lo stesso account per email, quel codice vale anche lì. Una segreteria che
scrivesse il codice di un terzo che controlla entrerebbe con SPID anche nelle scuole che arrivano dopo
(dopo che la persona ha accettato l'invito, ma la persona non vede quale codice c'è).

Con l'integrazione SEC-8 la seconda scuola non vede più `tax_code_mismatch` quando scrive il codice vero
(sarebbe un oracolo tra scuole): il conflitto oggi non lo nota nessuno.

**Decisione dell'umano**, tra per esempio:

- la persona conferma il proprio codice al primo accesso SPID o CIE e all'accettazione di ogni invito
  (vede il codice registrato, nascosto in parte);
- ogni scuola che aggiunge un account esistente dà il codice, e un codice diverso non si confronta in
  risposta ma sospende l'accesso SPID e avvisa la persona e le due segreterie;
- il codice lo scrive solo chi gestisce gli account del servizio.

Fatto quando: la decisione è in `docs/decisions.md`, è applicata con i suoi test, e `docs/auth.md` la
descrive.
