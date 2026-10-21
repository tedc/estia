# PERS-2 — Sportello del personale: allegati alla domanda

- Priorità: P1
- Area: Segreteria
- Livello: media
- Chi: —
- File: `apps/api/src/attachments/owner-access.ts`, `packages/domain/src/vocabulary.ts`
- Esempio: gli allegati `protocol_entry` in `apps/api/src/attachments/owner-access.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/attachments src/staff-requests`, poi `pnpm check`
- Fatto quando: un test e2e prova che il richiedente allega un'autocertificazione e che la vedono
  solo lui e chi decide
