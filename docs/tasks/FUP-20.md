# FUP-20 — Storico delle scelte dello studente maggiorenne e avviso ai genitori

- Priorità: P2
- Area: Famiglie (FAM-1)
- Livello: media
- Chi: —
- File: `apps/web/src/app/(app)/segreteria/studenti/[id]/page.tsx`, `apps/api/src/families/families.service.ts`, `packages/domain/src/vocabulary.ts` (`NOTIFICATION_KINDS`), `apps/api/src/school-settings/criteria.ts`
- Esempio: `GuardianConsentStateSchema.history` in `packages/contracts/src/families.ts`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: La scheda dello studente in segreteria mostra lo storico delle scelte (già in `GET students/:id/guardian-consent`). Una voce nuova sceglie se i genitori ricevono una notifica quando lo studente cambia la scelta (all'inizio no: privacy dello studente), solo con l'id, mai con il contenuto della scelta.

Aperto da FAM-1 (8/11).
