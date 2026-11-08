# CONF-8 — Quali registri delle delibere legge tutto il personale

- Priorità: P3
- Area: Scelte della scuola (decisione dell'8/11: niente di fisso nel codice)
- Livello: facile
- Chi: Claude (card/conf-8)
- File: `PUBLIC_REGISTER` e `requireRegisterAccess` (la scheda diceva `requireBodyReader`) in `apps/api/src/deliberations/deliberations.service.ts`, gruppo `DELIBERATIONS` di `criteria.ts`
- Esempio: il gruppo `DELIBERATIONS`; il cruscotto delle supplenze configurabile (`COVER` in `apps/api/src/school-settings/criteria.ts`, `rankCandidates` in `packages/domain/src/cover.ts`)
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: colonna `schools.public_register_body_kinds body_kind[]` nel gruppo `DELIBERATIONS`. Predefinito: collegio dei docenti, consiglio d'istituto, giunta. La presidenza la cambia da una schermata, ogni modifica finisce in `audit_log`.

Di legge è solo la pubblicità all'albo degli atti del consiglio d'istituto (D.Lgs. 297/1994 art. 43).

Trovata dalla revisione dell'8/11 delle scelte della scuola fisse nel codice (`docs/decisions.md`).

Fatto il 8/11: `schools.public_register_body_kinds` nel gruppo `DELIBERATIONS` (`publicRegisterFor` di `/school/deliberation-settings`), `isPublicRegister` nel dominio, blocco «Organi collegiali» in `/segreteria/parametri`; e2e in `apps/api/src/deliberations/conf-8.e2e.test.ts`. Migrazioni 0157 e 0158 (colonna, `GRANT UPDATE`, vincolo che esclude `glo`); il GLO non si apre mai a tutto il personale (dati sanitari di uno studente).
