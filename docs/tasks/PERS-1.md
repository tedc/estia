# PERS-1 — Sportello del personale: notifiche a richiedente e a chi decide

- Priorità: P1
- Area: Segreteria
- Livello: media
- Chi: —
- File: `apps/api/src/staff-requests/staff-requests.service.ts`, `packages/domain/src/vocabulary.ts`
- Esempio: `apps/api/src/common/notify.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/staff-requests`, poi `pnpm check`
- Fatto quando: un test e2e prova una notifica in coda a chi decide alla presentazione e al
  richiedente alla decisione, senza il tipo della domanda nel testo
