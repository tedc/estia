# Test

## Cosa si testa

- **Ogni regola di `domain`**, con i casi limite (vuoto, fuori scala, formati sbagliati).
- **Ogni tabella con dati di scuola**: un test RLS in `packages/db/src/rls.test.ts` che dimostra
  che un'altra scuola non legge e non scrive.
- **Ogni endpoint**: richiesta valida, richiesta non valida (errore con codice stabile), utente
  senza permesso.
- **Ogni bug corretto**: un test che falliva prima della correzione.

Non si testano costruttori banali o getter.

## Come

- vitest; i file `*.test.ts` stanno accanto al codice.
- Dentro un file: import, costanti, casi di test, in fondo le funzioni di supporto.
- `describe` per gruppo solo con almeno due test; al massimo due livelli.
- Un'asserzione su un errore controlla il **motivo**, non solo che ci sia un errore
  (vedi `expectDatabaseError` in `packages/db/src/rls.test.ts`): un test che passa per il motivo
  sbagliato è peggio di nessun test.
- Dati di esempio sempre inventati. Mai nomi o dati veri di studenti, nemmeno nei fixture.

## Database

- Solo il Postgres locale di Docker. `assertTestDatabase()` rifiuta tutto il resto.
- Il database di test viene **ricostruito dalle migrazioni a ogni esecuzione**
  (`packages/db/test/global-setup.ts`): i risultati non dipendono dalle esecuzioni precedenti.
- Ogni test crea le proprie scuole con id nuovi (`seedSchool()` in `packages/db/test/database.ts`);
  i file girano in parallelo e non si pestano i piedi.
- Senza `TEST_DATABASE_URL` la suite RLS è saltata e vitest lo segnala. In CI non è mai saltata.
- Mai chiamare servizi esterni veri (AI, email, SPID): si sostituiscono con finti locali.
