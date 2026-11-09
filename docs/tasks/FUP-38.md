# FUP-38 — Colloqui e pagella: il coordinatore registra la consegna, «avvenuto» si annulla, chi conferma

- Priorità: P2
- Area: Flussi ibridi (HYB-10)
- Livello: media
- Chi: —
- File: `apps/api/src/scrutiny/report-card-receipts.service.ts`, `apps/api/src/meetings/meetings.service.ts`, `apps/api/src/school-settings/criteria.ts` (`MEETING_REPORT_CARDS`), `packages/domain/src/hybrid-consents.ts`
- Esempio: `report-card-receipts.service.ts`, regola della scuola già esistente
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Una voce sceglie se il coordinatore di classe registra la consegna su carta della pagella (all'inizio solo la segreteria). «Colloquio avvenuto» si annulla con motivo e autore, come ogni atto. Una voce sceglie chi conferma la pagella di uno studente maggiorenne: un genitore, lo studente o entrambi (all'inizio: come oggi).

Aperto da HYB-10 (9/11).
