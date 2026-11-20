# FUP-45 — Cancellare i byte dei file quando si cancellano i dati

- Priorità: P2
- Area: Allegati (PERS-10)
- Livello: difficile
- Chi: —
- File: `apps/api/src/storage/file-storage.ts`, `apps/api/src/storage/local.ts`, `apps/api/src/storage/s3.ts`, `apps/api/src/storage/storage.test.ts`, il modulo MAD del worker in `apps/api/src/worker`
- Esempio: `apps/api/src/storage/s3.ts`
- Controllo: test del driver locale e S3, un e2e della cancellazione, poi `pnpm check`
- Fatto quando: `FileStorage` ha un `delete` (locale e S3) e i curriculum di una MAD scaduta o cancellata spariscono davvero dallo storage, non solo dal database; la cancellazione dei dati scaduti lo fa nel giro del worker e registra il fatto.

Aperto da PERS-10 (9/11): lo storage non sa cancellare.

Stato (20/11): fatta dentro SEC-12 (gruppo «mad»): `FileStorage.delete` e `list` (locale e S3, test
in `apps/api/src/storage/storage.test.ts`), cancellazione del curriculum in `eraseDueMad` con il
file nei dettagli di `mad.erase`, pulizia giornaliera degli orfani (`sweepOrphanMadCurricula`),
e2e in `apps/api/src/staff-hiring/mad-sec-12.e2e.test.ts`. La scheda si può chiudere.
