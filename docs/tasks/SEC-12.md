# SEC-12 — Il modulo MAD pubblico: file, duplicati, tetti

- Priorità: P1
- Area: Personale › Messe a disposizione
- Livello: media
- Chi: gruppo «mad» (20/11), fatta; resta il punto «Aperto» qui sotto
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

Stato (20/11, gruppo «mad»):

1. Fatto, con FUP-45: `FileStorage.delete` e `list` (locale e S3, `DeleteObject` e ListObjectsV2);
   `eraseDueMad(db, storage)` cancella il file prima di azzerare la riga (se lo storage non
   risponde la MAD resta com'è e riprova al giro dopo) e scrive `curriculum: { storageKey,
   sha256, deleted }` nei dettagli di `mad.erase`. Gli orfani di prima: `sweepOrphanMadCurricula`,
   una volta al giorno nel worker, cancella le chiavi `<scuola>/mad_…` più vecchie di un'ora che
   nessuna offerta indica (`mad.curriculum_orphans_delete` in `audit_log`); scuole da
   `registro_schools_with_mad()` (migrazione 0290).
2. Fatto: il curriculum non confermato è in quarantena (`GET mad/applications/:id/curriculum`
   risponde 422 `mad_curriculum_quarantined`, la webapp lo dice) e si cancella con la MAD scaduta
   senza conferma. Il caricamento blocca la riga (`FOR UPDATE`) prima di scrivere il file; un file
   la cui riga non è stata scritta si cancella subito.
3. Fatto: `limits` in `POST /school/mad-settings` (`dailySubmissions`, `dailyUploadKb`,
   `dailyProtocolEntries`, `curriculumMaxKb`, colonne `schools.mad_*`, migrazione 0289), contati
   da `audit_log` del giorno italiano sotto un lock per scuola; oltre il tetto 429
   `mad_daily_limit` e una notifica `mad_limit` a chi ha `staff.admin`, una per limite e giorno
   (`mad.daily_limit` in `audit_log`). Il curriculum ha il suo limite (5 MB all'inizio, mai oltre
   `ATTACHMENT_MAX_BYTES`), anche in `maxCurriculumBytes` del modulo.
4. Fatto: la conferma sostituisce solo le MAD della stessa email; con un'altra email restano
   entrambe, `duplicateTaxCode` nell'elenco (etichetta «Codice fiscale doppio»), e l'indirizzo
   precedente riceve l'email `tax_code_reused`, senza l'altro indirizzo né il nome.

Revisione (20/11): l'indirizzo precedente riceve al più un avviso `tax_code_reused` al giorno per
offerta, anche se molti indirizzi riusano il codice fiscale; la pulizia degli orfani registra in
`audit_log` i file che ha davvero cancellato anche se lo storage si ferma a metà (gli altri al
giro dopo).

Test: `apps/api/src/staff-hiring/mad-sec-12.e2e.test.ts` (10), `storage.test.ts`, `mad.test.ts`.

Aperto: con il tetto delle protocollazioni raggiunto la conferma risponde «riprova domani»; se la
scadenza della conferma (`confirmHours`) passa prima, l'offerta decade e la persona deve
ricompilare. Se la scuola vuole che la conferma resti valida (protocollo differito al giorno dopo),
è una scelta da fare con la presidenza.
