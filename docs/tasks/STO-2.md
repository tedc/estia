# STO-2 — Antivirus sugli allegati

- Priorità: P2
- Area: 
- Livello: media
- Chi: —
- File: `apps/api/src/attachments/attachments.service.ts`
- Esempio: il controllo del tipo vero in `packages/domain/src/files.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/attachments`, poi `pnpm check`
- Fatto quando: un test con un file di prova EICAR prova il rifiuto con codice stabile
