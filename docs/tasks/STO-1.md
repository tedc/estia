# STO-1 — Fornitore S3 in UE per gli allegati

- Priorità: P2
- Area: 
- Livello: difficile
- Chi: —
- File: `apps/api/src/storage/s3.ts`, `docs/decisions.md`
- Esempio: `apps/api/src/storage/storage.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/storage`, poi `pnpm check`
- Fatto quando: scelto il fornitore (Garage, SeaweedFS o servizio gestito) e il driver provato
  contro di esso
