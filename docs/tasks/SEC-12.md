# SEC-12 — Il modulo MAD pubblico: file, duplicati, tetti

- Priorità: P1
- Area: Personale › Messe a disposizione
- Livello: media
- Chi: —
- File: l'invio pubblico `apps/api/src/staff-hiring/mad-public.service.ts` (invio righe 125-232, sostituzione
  righe 316-331, protocollo righe 292-305), l'elenco `apps/api/src/staff-hiring/mad.service.ts` (righe
  74-82), la cancellazione `apps/api/src/worker/mad.ts` (righe 232-264), lo storage
  `apps/api/src/storage/file-storage.ts`, `apps/api/src/storage/local.ts`, `apps/api/src/storage/s3.ts`
- Esempio: la scheda `docs/tasks/FUP-45.md` per la cancellazione dei byte; i test
  `apps/api/src/staff-hiring/mad.e2e.test.ts`
- Controllo: e2e dell'API (dopo la cancellazione la chiave non si apre più; un CV non confermato non resta;
  una MAD con lo stesso codice fiscale ma un'altra email non sostituisce la precedente; oltre il tetto
  della scuola il modulo risponde con un errore stabile), poi `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, M11, B11, B12, B13).
Cancellare una MAD scaduta azzera la chiave ma lascia il CV nello storage, orfano per sempre, mentre
`audit_log` dice `mad.erase` (già FUP-45). I CV si caricano senza account prima della conferma e non si
cancellano mai: un solo indirizzo riempie lo storage finché il modulo è aperto. Una MAD confermata con
il codice fiscale di un altro nasconde la sua offerta valida dall'elenco attivo. Ogni conferma prende un
numero di protocollo, senza tetto.

Fatto quando:

1. FUP-45 è fatta: `FileStorage.delete` e la cancellazione in `eraseDueMad`, con il file nei dettagli
   di `mad.erase`. Gli oggetti già orfani sotto ogni scuola sono ripuliti.
2. I CV prima della conferma stanno in quarantena e si cancellano alla scadenza della conferma, o si
   accettano solo dopo la conferma dell'email. Il caricamento blocca la riga prima di scrivere il file.
3. Un tetto giornaliero per scuola di invii e byte pubblici, e di voci di protocollo automatiche
   (parametri della scuola), con avviso alla segreteria; un limite di dimensione più basso per i CV.
4. La sostituzione avviene solo se l'email è la stessa della MAD precedente; altrimenti restano entrambe
   e l'elenco segnala il codice fiscale doppio. L'indirizzo precedente riceve un avviso.
