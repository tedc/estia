# PERS-5 — Delega del DS al vicario

- Priorità: P1
- Area: Segreteria
- Livello: difficile
- Chi: —
- File: `packages/domain/src/permissions.ts`, `apps/api/src/staff-requests/staff-requests.service.ts`
- Esempio: la specifica `apps/api/src/staff-requests/pers-5.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/staff-requests src/me`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/staff-requests/pers-5.e2e.test.ts` (commento `// TASK PERS-5`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Test di permesso negato che devono restare verdi: `apps/api/src/staff-requests/staff-requests.e2e.test.ts` (`not_your_decision`, `own_request`), `apps/api/src/me/staff-roles.e2e.test.ts` (capacità), `apps/api/src/people/grant-roles.e2e.test.ts` (nessuna autoassegnazione).

**Serve una migrazione (2026-10-21).** Una delega datata del DS al vicario va salvata (chi, a chi, da quando a quando, per che cosa): serve una tabella nuova. Per questo il livello è salito a `difficile`.

Fatto il 8/11: tabella `principal_delegations` (`pdl_`, revoca per annullamento) con `POST`/`GET principal-delegations` e `…/:id/cancel`, solo il dirigente; `delegationInForce` e `staffDecisionGround` nel dominio, integrati con la scelta `deputy` di CONF-1 (`standing`); gruppo `DELEGATIONS` (`schools.delegate_roles`, `delegation_protocol_required`) con blocco in Parametri; deleghe in «Ferie e permessi»; `decidedBy`, `decisionGround`, `decisionDelegationId` nelle risposte; e2e `pers-5.e2e.test.ts` senza skip. Migrazione da generare: vedi INTEGRATION-NOTES.md del branch.
