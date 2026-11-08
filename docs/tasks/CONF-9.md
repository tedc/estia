# CONF-9 — Preavviso di convocazione per tipo di organo

- Priorità: P3
- Area: Scelte della scuola (decisione dell'8/11: niente di fisso nel codice)
- Livello: facile
- Chi: —
- File: `convocationNoticeDays` in `apps/api/src/bodies/bodies.service.ts`, `checkConvocation` del dominio
- Esempio: `schools.convocation_notice_days` (gruppo `ORGANISATION`); il cruscotto delle supplenze configurabile (`COVER` in `apps/api/src/school-settings/criteria.ts`, `rankCandidates` in `packages/domain/src/cover.ts`)
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: oggi un solo preavviso per tutta la scuola, mentre i regolamenti ne fissano uno per organo. Colonna facoltativa `collegial_bodies.notice_days` che, vuota, ricade sul valore della scuola (o una mappa per tipo su `schools`), passata a `checkConvocation`. La presidenza la cambia da una schermata, ogni modifica finisce in `audit_log`.

Trovata dalla revisione dell'8/11 delle scelte della scuola fisse nel codice (`docs/decisions.md`).

Fatto il 8/11: mappa per tipo `schools.convocation_notice_by_kind` (un tipo assente usa il preavviso della scuola), `noticeDaysFor` passato a `checkConvocation`, `GET/POST school/convocation-settings`, blocco in «Parametri della scuola».
