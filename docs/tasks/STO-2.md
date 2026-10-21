# STO-2 — Antivirus sugli allegati

- Priorità: P2
- Area: 
- Livello: media
- Chi: —
- File: `apps/api/src/attachments/attachments.service.ts`
- Esempio: il controllo del tipo vero in `packages/domain/src/files.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/attachments`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/attachments/sto-2.e2e.test.ts` (`// TASK STO-2`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/attachments/attachments.e2e.test.ts` (`attachment_access_denied`, `type_not_recognised`)
