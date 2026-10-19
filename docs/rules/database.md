# Database

## Regole

1. **Ogni tabella con dati di una scuola** ha `school_id text not null references schools(id)`,
   `ENABLE` e `FORCE ROW LEVEL SECURITY`, una policy per `registro_app` su
   `current_setting('app.school_id', true)` e un test RLS.
2. **Grant minimi** a `registro_app`: solo le operazioni che servono. Gli atti del registro
   (voti, assenze, firme) non hanno `DELETE`; le correzioni sono righe di annullamento.
3. **Migrazioni**: generate (`db:generate`) o scritte (`--custom`), **rilette**, solo additive.
   Una migrazione unita non si modifica: se era sbagliata, se ne scrive un'altra.
4. **Mai** `drizzle-kit push`, mai un database ombra, mai `migrate` con l'URL di produzione
   dalla propria macchina. In arthistory un database ombra puntato sull'indirizzo vero ha
   svuotato la produzione (09/10/2026).
5. **Rinominare o togliere una colonna** richiede tre passi in rilasci separati: aggiungere la
   nuova, migrare i dati e il codice, togliere la vecchia.
6. Date e ore sempre `timestamp with time zone`. Le date scolastiche (giorno di lezione) sono
   `date`, nel fuso dell'istituto.
7. Id primari `text` con il prefisso di `packages/domain/src/ids.ts`, generati dall'applicazione.
8. **Chiavi esterne con la scuola**: ogni riferimento a una tabella con dati di scuola usa
   `sameSchool()` e la tabella riferita ha `tenantKey()` (`packages/db/src/schema/columns.ts`).
   Le chiavi esterne normali aggirano la RLS.
9. **Una `CHECK` che vale `NULL` passa.** Scrivi sempre `col is not null and …` quando il valore
   è obbligatorio in un caso: il 19/10/2026 un ritardo senza minuti passava il controllo, e
   l'ha scoperto un test.
10. **Correggere un vincolo con dati già presenti**: la migrazione deve prima sistemare o
    segnalare i dati che lo violano, altrimenti fallisce in produzione come è fallita sul
    database di test.

## Due ruoli

| Ruolo          | Usato da              | Può                                                     |
|----------------|-----------------------|---------------------------------------------------------|
| `registro`     | migrazioni            | tutto sullo schema; mai usato dall'applicazione         |
| `registro_app` | API, worker           | solo i grant delle migrazioni, sempre sotto RLS         |
