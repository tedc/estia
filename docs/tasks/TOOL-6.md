# TOOL-6 — Chi può collegare uno strumento: decidere ruolo per ruolo

- Priorità: P1
- Area: Strumenti separati › Accesso (PRV-2)
- Livello: umano
- Chi: — (serve una decisione dell'umano)
- File: `SCOPE_CAPABILITY` e `mayGrantScopes` in `packages/domain/src/client-access.ts`, il controllo a ogni
  chiamata `apps/api/src/client-access/client-token.guard.ts`, il consenso
  `apps/api/src/client-access/api-clients.service.ts`
- Esempio: la regola di oggi, una riga per permesso
- Controllo: test di dominio in `packages/domain/src/client-access.test.ts`, e2e `tool-1.e2e.test.ts`,
  `tool-2.e2e.test.ts`, `prv-2.e2e.test.ts`, poi `pnpm check`

Dall'integrazione degli strumenti del 20/11. Oggi (`SCOPE_CAPABILITY`): «Verifica» la collega un docente
(`teaching`); «Supplenze» un docente o la presidenza (`teaching` o `presidenza`); «Orario» l'ufficio
(`register.admin`). Il permesso si ricontrolla a ogni chiamata: chi perde il ruolo perde lo strumento.

Da decidere:

1. «Supplenze» per la referente delle supplenze che non è nella presidenza, per la segreteria e per il DSGA
   (oggi no). Un docente qualunque può collegarla, ma `GET /client/cover` risponde solo alla presidenza: va
   tenuto o ristretto?
2. «Orario» anche per un docente incaricato dell'orario (oggi solo l'ufficio).
3. Se la scuola deve poter cambiare queste righe (allora un gruppo di
   `apps/api/src/school-settings/criteria.ts` con i valori di oggi come iniziali).

Fatto quando: la decisione è in `docs/decisions.md` e, se cambia qualcosa, `SCOPE_CAPABILITY` e i test la
seguono.
