# CONF-10 — Modello del verbale di scrutinio ed etichette degli esiti

- Priorità: P3
- Area: Scelte della scuola (decisione dell'8/11: niente di fisso nel codice)
- Livello: media
- Chi: —
- File: `OUTCOME_WORDS` e `scrutinyMinutesDraft` in `packages/domain/src/outcomes.ts`, `apps/api/src/scrutiny/`
- Esempio: i gruppi di `criteria.ts`; il cruscotto delle supplenze configurabile (`COVER` in `apps/api/src/school-settings/criteria.ts`, `rankCandidates` in `packages/domain/src/cover.ts`)
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: il testo del verbale e le parole degli esiti sono fissi nel dominio; gli esiti sono di legge, la formulazione del verbale è un documento della scuola. Modello per scuola con segnaposto (`{className}`, `{schoolYear}`, `{students}`) ed etichette; `scrutinyMinutesDraft(facts, template, labels)`. Predefinito: il testo di oggi. La presidenza la cambia da una schermata, ogni modifica finisce in `audit_log`.

Bassa perché il testo è una bozza che il consiglio corregge e approva.

Trovata dalla revisione dell'8/11 delle scelte della scuola fisse nel codice (`docs/decisions.md`).

Fatto il 8/11: `scrutinyMinutesDraft(facts, template, labels)` e `checkMinutesTemplate` nel dominio,
`GET/POST school/scrutiny-minutes-settings` (in lettura anche `defaults`), colonne
`schools.scrutiny_minutes_template` e `scrutiny_minutes_labels` (vuote = proposta del registro),
blocco «Verbale dello scrutinio» in `/segreteria/parametri`; test in
`apps/api/src/scrutiny/conf-10.e2e.test.ts` e `packages/db/src/scrutiny-minutes-model.test.ts`.
