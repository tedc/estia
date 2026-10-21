# STO-1 — Fornitore S3 in UE per gli allegati

- Priorità: P2
- Area: 
- Livello: umano
- Chi: — (serve l'umano: la scelta del fornitore in UE)
- File: `apps/api/src/storage/s3.ts`, `docs/decisions.md`
- Esempio: `apps/api/src/storage/storage.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/storage`, poi `pnpm check`
- Fatto quando: scelto il fornitore (Garage, SeaweedFS o servizio gestito) e il driver provato
  contro di esso
