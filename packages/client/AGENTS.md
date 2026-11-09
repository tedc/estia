# packages/client (L0)

Client TypeScript dell'API, per chi sviluppa su di noi: integrazioni, strumenti collegati,
script della scuola. Generato dall'OpenAPI che l'API serve su `/docs` (`/docs-json`).
Nessuna dipendenza: solo `fetch` e i built-in.

- `src/paths.ts` è **generato**: non si modifica a mano. Dopo ogni cambio di rotte, corpi o
  risposte dell'API: `pnpm --filter @registro/client generate` (senza API né database).
  `apps/api/src/common/openapi-client.test.ts` fallisce se il file non corrisponde al codice.
- `src/generate.ts` legge la parte di JSON Schema che `z.toJSONSchema` produce; nelle risposte
  i valori enumerati restano aperti (`| (string & {})`): l'API ne aggiunge, i client li
  tollerano (`docs/rules/api-conventions.md`).
- `src/client.ts`: `createClient({ baseUrl, schoolId, token })`, poi
  `client.get('/students/{id}', { path: { id } })`. Non lancia per una risposta dell'API:
  `ok` dice se c'è `data` o un `error` con il `code` stabile.
- Le risposte che l'API non descrive (`@ApiOkResponse`) restano `unknown`: si descrivono
  nell'API, non qui.
