# SEC-24 — Telefono e codici di riserva persi

- Priorità: P1
- Area: Sicurezza › Accesso
- Livello: umano
- Chi: —
- File: il secondo fattore in `apps/api/src/auth/auth.ts` e `apps/api/src/me/me.controller.ts` (`me/second-factor/*`), le tabelle
  `auth_two_factors` e `users.two_factor_enabled` in `packages/db/src/schema/auth.ts`, `docs/auth.md` ›
  Secondo fattore, `docs/security.md`
- Esempio: la chiusura delle sessioni di un membro, `POST members/:userId/sessions/close` (SEC-5), con
  motivo e `audit_log`
- Controllo: e2e dell'API (lo sblocco toglie l'app e i codici, chiude le sessioni, scrive `audit_log` in
  ogni scuola della persona, manda l'avviso; chi non ne ha il potere riceve 403), poi `pnpm check`

Dall'integrazione dei gruppi di sicurezza del 20-21/11 (SEC-4, «Resta aperto»). Chi perde il telefono e
i codici di riserva e non ha SPID o CIE oggi resta fuori dai ruoli che chiedono il secondo fattore: lo
sblocca solo chi gestisce il database (`delete from auth_two_factors …`,
`update users set two_factor_enabled = false`), senza traccia.

**Decisione dell'umano**: chi sblocca (la presidenza di ogni scuola della persona, insieme? l'amministratore
del servizio? la persona stessa con SPID o CIE, che già vale come due fattori?) e con quale prova
dell'identità (di persona, con il documento, come per la consegna delle credenziali).

Fatto quando:

1. La decisione è in `docs/decisions.md`.
2. Un'azione registrata con motivo toglie app e codici, chiude tutte le sessioni della persona e le
   manda l'avviso (SEC-23); la persona deve rifare l'attivazione con SPID/CIE o con un collegamento per
   email.
3. Una schermata per chi ne ha il potere, accessibile (WCAG 2.1 AA), e la procedura in `docs/auth.md`.
