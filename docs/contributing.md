# Contribuire

Benvenuto. Prima di scrivere codice leggi `AGENTS.md` (vale anche per le persone): regole d'oro,
livelli e checklist finale.

## Flusso

1. Scegli una voce da `docs/gaps.md` e scrivici accanto il tuo nome.
2. Ramo dal `main`: `feat/<cosa>`, `fix/<cosa>`.
3. Commit piccoli e convenzionali (`feat(api): add grades endpoint`).
4. `pnpm check` verde, poi pull request con: cosa cambia, perché, come l'hai provato.
5. Aggiorna `docs/devlog.md`, e `docs/decisions.md` se hai preso una decisione.

## Ricette

### Aggiungere una regola di dominio

1. File in `packages/domain/src/<area>.ts`: funzioni pure, nessun import esterno.
2. Esportala da `packages/domain/src/index.ts`.
3. Test accanto (`<area>.test.ts`) con i casi limite.
4. Se la regola dipende da una scelta della scuola (come il valore di «+»), è un parametro,
   mai una costante.

### Aggiungere una tabella con dati di scuola

1. Schema in `packages/db/src/schema/<area>.ts` con `schoolId` e riferimento a `schools`;
   esportalo da `packages/db/src/schema/index.ts`.
2. `pnpm --filter @registro/db db:generate --name <area>` e rileggi l'SQL.
3. Migrazione `--custom` con `ENABLE`/`FORCE ROW LEVEL SECURITY`, grant minimi e policy
   (modello: `packages/db/drizzle/0001_rls.sql`).
4. Test in `packages/db/src/rls.test.ts`: lettura isolata e scrittura rifiutata.
5. Aggiorna `docs/data-model.md`.

### Aggiungere un endpoint

1. Schemi di richiesta e risposta in `packages/contracts/src/<area>.ts`.
2. Modulo in `apps/api/src/<area>/` (controller + modulo), registrato in `apps/api/src/app.module.ts`.
3. Validazione con `ZodValidationPipe`, documentazione con `openApiSchema()`.
4. Accesso ai dati solo dentro `withTenant()`; scrittura e riga di `audit_log` nella stessa transazione.
5. Test: valido, non valido, senza permesso.

## Licenza dei contributi

Contribuendo accetti che il tuo codice sia distribuito con licenza AGPL-3.0-or-later. Codice
preso da altri progetti: solo con licenza compatibile, citandone la provenienza nel commit e nel
file.
