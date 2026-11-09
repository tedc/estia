# FUP-32 — Verbale dello scrutinio: date in italiano e modelli per tipo

- Priorità: P2
- Area: Scrutini (CONF-10)
- Livello: media
- Chi: —
- File: `packages/domain/src/outcomes.ts`, `apps/api/src/school-settings/criteria.ts` (`SCRUTINY_MINUTES`), `apps/web/src/app/(app)/segreteria/parametri/page.tsx`
- Esempio: `{date}` nel modello di `packages/domain/src/outcomes.ts`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: `{date}` nel verbale esce in formato italiano (GG/MM/AAAA) e non più ISO. La scuola può avere un modello diverso per scrutinio intermedio, finale e integrativo (all'inizio lo stesso modello per tutti).

Aperto da CONF-10 (8/11).
