# FUP-57 — Conservazione del protocollo: riservate oscurate, plessi chiusi, chi cambia i parametri

- Priorità: P2
- Area: Protocollo (PROT-1)
- Livello: media
- Chi: —
- File: `apps/api/src/protocol/preservation.service.ts`, `apps/api/src/school-settings/criteria.ts` (`PRESERVATION`)
- Esempio: il gruppo `PRESERVATION` e `apps/api/src/protocol/prot-1.e2e.test.ts`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Una voce dice se al conservatore va il registro intero o quello con le riservate oscurate (all'inizio intero, come oggi). Le chiusure del calendario di un solo plesso possono fermare anche la segreteria, a scelta della scuola. Una voce di `writers` dice chi cambia i parametri (all'inizio come oggi).

Aperto da PROT-1 (8/11).
