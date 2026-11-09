# FUP-74 — Rendiconto precompilato: fonti nella nuova voce e date ripetute

- Priorità: P2
- Area: Compensi (COMP-4)
- Livello: media
- Chi: —
- File: `apps/web/src/app/(app)/segreteria/mof/page.tsx`, `apps/web/src/app/(app)/segreteria/mof/report-sources.tsx`, `apps/api/src/compensation/reports.service.ts`, `packages/domain/src/compensation-reports.ts`
- Esempio: `ReportSourcesDialog` in `report-sources.tsx`
- Controllo: un e2e dell'API e un test del dominio, poi `pnpm check`
- Fatto quando: Il dialogo di nuova voce del fondo sceglie subito le fonti del rendiconto. Due nomine sulla stessa fonte non propongono le stesse date due volte. Le ore di supplenza contano i minuti veri o 60 minuti, come sceglie `COMPENSATION_REPORTS`. Aggiungere una fonte non richiede più di sostituire il vincolo `CHECK`.

Aperto da COMP-4 (8/11).
