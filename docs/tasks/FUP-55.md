# FUP-55 — Registro di protocollo di emergenza: annullamento, riservate, CSV, stampa

- Priorità: P2
- Area: Protocollo (PROT-5)
- Livello: difficile
- Chi: —
- File: `apps/api/src/protocol/emergency.service.ts`, `apps/api/src/protocol/emergency.controller.ts`, `packages/db/src/schema/protocol.ts`, `apps/web/src/app/(app)/segreteria/protocollo/page.tsx`
- Esempio: `POST /protocol/emergency` ed `apps/api/src/protocol/protocol.service.ts`
- Controllo: un e2e dell'API e un test del dominio, poi `pnpm check`
- Fatto quando: Una registrazione di emergenza si annulla con motivo prima della chiusura; il registro di emergenza accetta allegati e la riservatezza; il CSV giornaliero ha la colonna del numero di emergenza; il registro si stampa su carta. L'indice `protocol_emergency_entries_number_unique` comprende anche `school_id`.

Aperto da PROT-5 (8/11).
