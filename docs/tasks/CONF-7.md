# CONF-7 — Giorni di pubblicazione all'albo per tipo di atto

- Priorità: P3
- Area: Scelte della scuola (decisione dell'8/11: niente di fisso nel codice)
- Livello: facile
- Chi: —
- File: `DEFAULT_PUBLICATION_DAYS` in `packages/domain/src/albo.ts`, `apps/api/src/albo/albo.service.ts`
- Esempio: i gruppi di `criteria.ts`; il cruscotto delle supplenze configurabile (`COVER` in `apps/api/src/school-settings/criteria.ts`, `rankCandidates` in `packages/domain/src/cover.ts`)
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: oggi la durata si cambia solo atto per atto; il regolamento dell'albo di solito fissa un valore per tipo. Giorni predefiniti per tipo di atto della scuola (gruppo `ALBO` con una colonna jsonb su `schools`, o una tabella); la costante resta solo come valore iniziale (15 giorni). La presidenza la cambia da una schermata, ogni modifica finisce in `audit_log`.

Trovata dalla revisione dell'8/11 delle scelte della scuola fisse nel codice (`docs/decisions.md`).

Fatto il 8/11: `schools.albo_publication_days` (gruppo `ALBO`, `GET`/`POST school/albo-settings`), `publicationDays` nel dominio, blocco «Giorni di pubblicazione per tipo di atto» nell'albo della segreteria.
