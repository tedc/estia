# Convenzioni dell'API

L'API è pubblica: la usano la nostra webapp, l'app, le integrazioni, gli agenti e terzi.
Una modifica che rompe un client è un bug.

## Forma

- REST su JSON, nomi delle risorse in inglese e al plurale: `/classes/{id}/grades`.
- Campi in camelCase. Date `YYYY-MM-DD`, istanti ISO 8601 con fuso.
- Id sempre con prefisso (`grd_…`). Un id dell'entità sbagliata è un `400`, non un `404`.
- Liste paginate con cursore: `?limit=&cursor=`, risposta `{ items, nextCursor }`.

## Contratti

- Ogni richiesta e risposta ha uno schema in `packages/contracts`. Il controller valida con
  `ZodValidationPipe` e documenta con `openApiSchema()`.
- I valori enumerati si **aggiungono**, non si cambiano né si tolgono. I client devono
  tollerare valori sconosciuti.
- Campi nuovi nelle risposte: sempre facoltativi per chi legge.

## Errori

Forma unica (`ApiErrorSchema`):

```json
{ "error": { "code": "validation_failed", "message": "…", "requestId": "…" } }
```

`code` è stabile e documentato; `message` è per le persone e può cambiare. Mai dettagli interni
(query, stack, nomi di tabelle) nel messaggio.

## Versioni

Fino alla prima scuola in produzione l'API può cambiare. Dopo: modifiche incompatibili solo
con una nuova versione (`/v2/…`) e un periodo di convivenza annunciato.
