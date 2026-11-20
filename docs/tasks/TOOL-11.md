# TOOL-11 — «Verifica»: allegare la prova da fuori e i gruppi di studio

- Priorità: P2
- Area: Strumenti separati › Verifica
- Livello: difficile
- Chi: —
- File: `apps/verifica/src/register-gateway.ts`, `apps/api/src/client-access/client-api.service.ts`,
  `CLIENT_SCOPES` in `packages/domain/src/client-access.ts`, il vincolo `api_clients_scopes_check` in
  `packages/db/src/schema/client-access.ts`, gli allegati `POST /attachments` (PRV-1)
- Esempio: da dentro il registro la prova si allega già con `POST /attachments` (`assessment`)
- Controllo: e2e dell'API in `apps/api/src/client-access/`, e2e di `apps/verifica`, poi `pnpm check`

Resta da TOOL-4 (chiusa il 20/11/2026), due punti piccoli:

1. **Allegare da fuori.** Collegata con OAuth, «Verifica» non può allegare la prova alla verifica: non c'è un
   permesso. Il pannello dice di salvare il file e allegarlo nel registro. Fatto quando: un permesso nuovo
   (aggiunto in fondo a `CLIENT_SCOPES`, migrazione che allarga il vincolo) e una rotta `/client/…` per
   allegare, oppure la decisione di non farlo in `docs/decisions.md`.
2. **Gruppi di studio.** Da dentro il registro gli studenti vengono da `/classes/{id}/enrollments?date=`: per
   una verifica di un gruppo il docente vede tutta la classe nell'abbinamento. Fatto quando: lo strumento
   mostra solo gli studenti della verifica (dal gruppo, se c'è), come fa già `GET /client/assessments/:id/students`.
