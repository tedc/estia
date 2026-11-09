# FUP-5 — Le circolari protocollate seguono le regole di pubblicazione

- Priorità: P1
- Area: Comunicazioni (CONF-4)
- Livello: media
- Chi: —
- File: `apps/api/src/communications/circulars.service.ts` (`publish`), `packages/domain/src/communications.ts`, `apps/api/src/communications/publisher.ts`, `apps/api/src/communications/circulars.e2e.test.ts`
- Esempio: `publish` in `apps/api/src/communications/communications.service.ts`, che controlla `mayPublish` prima di scrivere
- Controllo: un e2e dell'API (`circulars.e2e.test.ts`) che cambia la regola di un ambito e ne vede il rifiuto, poi `pnpm check`
- Fatto quando: Oggi una circolare si firma e pubblica senza passare da `mayPublish`. La pubblicazione di una circolare con destinatari per plesso o per classe applica la stessa regola delle comunicazioni (`PublishPolicy`), con gli stessi codici d'errore stabili, oppure una scelta della scuola distinta se la presidenza vuole che le circolari le pubblichi solo la dirigenza (valore iniziale: come oggi). Le circolari già pubblicate non cambiano.

Aperto da CONF-4 (8/11).
