# CONF-4 — Chi può pubblicare comunicazioni e a chi

- Priorità: P2
- Area: Scelte della scuola (decisione dell'8/11: niente di fisso nel codice)
- Livello: media
- Chi: Claude Code (card/conf-4)
- File: `mayPublish` in `packages/domain/src/communications.ts`, `apps/api/src/communications/`, la schermata dei parametri
- Esempio: i gruppi di `criteria.ts`; il cruscotto delle supplenze configurabile (`COVER` in `apps/api/src/school-settings/criteria.ts`, `rankCandidates` in `packages/domain/src/cover.ts`)
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: oggi: scuola e plesso solo l'amministrazione, la classe ogni suo docente, le persone tutto il personale; il fiduciario di plesso non scrive al suo plesso e la scuola non può riservare la classe al coordinatore. `PublishPolicy` per ambito (`school`, `campus` anche con l'incarico di referente di plesso, `class`: `class_teachers` | `coordinator` | `admin`, `people`), gruppo `COMMUNICATIONS`; `mayPublish` la riceve. Predefinito: come oggi. La presidenza la cambia da una schermata, ogni modifica finisce in `audit_log`.

Base normativa: nessuna, organizzazione interna.

Trovata dalla revisione dell'8/11 delle scelte della scuola fisse nel codice (`docs/decisions.md`).

Fatto il 8/11: `PublishPolicy` con la scelta come parametro di `mayPublish`, gruppo `COMMUNICATIONS` (colonne `publish_*_rule` su `schools`), `GET`/`POST school/communication-settings`, blocco «Chi pubblica le comunicazioni» in Parametri; e2e in `apps/api/src/communications/publish-policy.e2e.test.ts`. Migrazioni 0149-0150; «Nuova comunicazione» offre al personale gli ambiti non riservati all'amministrazione.
