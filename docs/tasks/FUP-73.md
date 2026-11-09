# FUP-73 — Moduli, uscite e circolari su carta: scansioni e regole

- Priorità: P2
- Area: Flussi ibridi (HYB-2, HYB-3)
- Livello: media
- Chi: —
- File: `apps/api/src/consents/consents.service.ts`, `apps/api/src/communications/circular-paper.service.ts`, `apps/api/src/trips/trips.service.ts`, `packages/domain/src/circular-paper.ts`, `apps/api/src/school-settings/criteria.ts`
- Esempio: `apps/api/src/common/paper-records.ts`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Il foglio firmato degli accompagnatori si allega come scansione. Tre voci: quante firme ha un tagliando (all'inizio due con `all_guardians`); un'adesione su carta dopo la scadenza si accetta o no (all'inizio sì, come oggi); una dichiarazione su carta dopo quella del registro vale o si rifiuta (all'inizio vale l'ultima). Il blocco comunicazioni in Parametri espone anche le due scelte sulle circolari ibride.

Aperto da HYB-2 e HYB-3 (8-9/11).
