# FUP-56 — Segnatura di protocollo: schema ufficiale, registrazioni precedenti, chi scrive, timbro

- Priorità: P2
- Area: Protocollo (PROT-7)
- Livello: media
- Chi: —
- File: `apps/api/src/protocol/protocol.service.ts`, `packages/domain/src/protocol.ts`, `apps/api/src/school-settings/criteria.ts` (`PROTOCOL_SEGNATURA`)
- Esempio: `GET protocol/entries/:id/segnatura.xml`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: L'XML della segnatura passa la validazione sullo schema XSD ufficiale dell'allegato 6 (il file si mette nel repository). Le registrazioni fatte prima dei codici si possono timbrare senza cambiare il numero. Una voce sceglie chi scrive i codici (all'inizio dirigente e DSGA) e il formato del timbro di testo (all'inizio quello di oggi).

Aperto da PROT-7 (9/11).
