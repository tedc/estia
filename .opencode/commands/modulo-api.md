---
description: Aggiunge un modulo API completo - dominio, tabella con RLS, contratti, endpoint, test e documenti
---
Aggiungi il modulo API descritto qui: $ARGUMENTS

Modulo da copiare nella forma: `apps/api/src/textbooks/` (con `packages/domain/src/textbooks.ts`,
`packages/db/src/schema/textbooks.ts`, `packages/db/drizzle/0068_textbooks_rls.sql`,
`packages/db/src/textbooks.test.ts`, `packages/contracts/src/textbooks.ts`). Prima di cominciare
leggi `docs/rules/database.md` e `docs/contributing.md` › Ricette. Nel testo sotto `<area>` è il
nome del modulo in inglese, al singolare o plurale come gli altri (`textbooks`, `trips`).

1. **Dominio puro con test.** Regole in `packages/domain/src/<area>.ts`, solo funzioni pure e
   built-in di Node; esportale da `packages/domain/src/index.ts`; test accanto
   (`<area>.test.ts`) con i casi limite. Le scelte della scuola sono parametri con un default,
   mai costanti nascoste.
   Controllo: `pnpm --filter @registro/domain exec vitest run src/<area>.test.ts`.
2. **Id con prefisso nuovo.** Aggiungi il prefisso (tre lettere, mai già usato) in
   `packages/domain/src/ids.ts` e lo stesso in `packages/contracts/src/common.ts`. Si aggiungono,
   non si rinominano.
3. **Vocabolario.** Valori enumerati in `packages/domain/src/vocabulary.ts` e ripetuti uguali in
   `packages/contracts/src/<area>.ts`; aggiungi la coppia al test
   `apps/api/src/common/vocabulary.test.ts`. I valori si aggiungono, non si cambiano.
4. **Enum di Postgres.** In `packages/db/src/schema/enums.ts` aggiungi il nome al blocco
   `import` in cima (in ordine alfabetico) e il `pgEnum` in fondo al file. Modifica a mano con
   l'editor: **mai sostituzioni automatiche** (`sed`, cerca e sostituisci) su questo file.
5. **Schema.** `packages/db/src/schema/<area>.ts` che parte da `...tenantColumns()`, con
   `tenantKey()` e `sameSchool()` per ogni riferimento a un'altra tabella della scuola e, se è un
   atto, `...cancellationColumns()`. Esportalo da `packages/db/src/schema/index.ts` (file
   condiviso: una riga, rileggi prima di scrivere).
6. **Migrazione generata.** `pnpm --filter @registro/db db:generate --name <area>`, poi rileggi
   l'SQL: deve essere **solo additivo** (`CREATE`, `ALTER ... ADD`). Se compare un `DROP`, un
   `RENAME` o un cambio di tipo, fermati e correggi lo schema. Mai `drizzle-kit push`.
7. **Migrazione RLS.** `pnpm --filter @registro/db db:generate --custom --name <area>_rls` e
   scrivila sul modello di `packages/db/drizzle/0068_textbooks_rls.sql`:
   `SELECT registro_enable_tenant_rls('<tabella>'::regclass)`, grant minimi a `registro_app`
   (`SELECT, INSERT` e `UPDATE` solo sulle colonne che cambiano), trigger `guard_cancellation`
   per gli atti, trigger per le regole «una volta sola».
8. **Test del database.** `packages/db/src/<area>.test.ts` sul modello di
   `packages/db/src/textbooks.test.ts`: isolamento tra scuole, grant, trigger.
   Controllo: `pnpm --filter @registro/db exec vitest run src/<area>.test.ts` (Postgres avviato).
9. **Contratti zod.** Richieste e risposte in `packages/contracts/src/<area>.ts`, esportate da
   `packages/contracts/src/index.ts`. Id validati con il prefisso.
10. **Service e controller.** In `apps/api/src/<area>/`: `<area>.service.ts` con la logica (che
    chiama il dominio) e `<area>.controller.ts` sottile, con `ZodValidationPipe` e
    `openApiSchema()`. Registra controller e service in `apps/api/src/app.module.ts` (file
    condiviso: righe piccole, rileggi prima di scrivere).
11. **Scritture.** Ogni scrittura passa da `SchoolActions.write` (`apps/api/src/common/actions.ts`):
    dentro `withTenant()`, con la riga di `audit_log` nella stessa transazione. Le letture da
    `SchoolActions.read`. Dati personali non necessari fuori dall'audit. Errori con codici
    stabili in `apps/api/src/common/api-errors.ts`.
12. **Test end-to-end.** `apps/api/src/<area>/<area>.e2e.test.ts` con `startHarness()` e
    `setUpSchool()` (`apps/api/test/school.ts`), come `apps/api/src/textbooks/textbooks.e2e.test.ts`:
    caso valido, non valido, senza permesso, e un'altra scuola che non vede nulla.
    Controllo: `pnpm --filter @registro/api exec vitest run src/<area>`.
13. **Documenti.**
    - `docs/data-model.md`: la tabella con il prefisso e il significato, la regola di dominio.
    - `docs/decisions.md`: voce datata (Decisione, Perché) e **«Da verificare»** per ogni regola
      di legge incerta, con la fonte.
    - `docs/devlog.md`: una riga nella voce del giorno (cosa, numero di test prima → dopo, cosa
      resta).
    - `docs/gaps.md`: chiudi la scheda (riga in «Chiuse» con la data) e aggiungi come schede nuove
      ciò che resta aperto.
    - `memory/current-task.md`: stato e prossima azione.
14. **Controllo finale.** `docker compose up -d`, poi `pnpm check > /tmp/check.log 2>&1; echo $?`
    deve stampare 0. Se no, leggi il log, correggi, rilancia.
15. **Commit.** Solo dopo il controllo verde, **con un comando a parte** (mai concatenato al
    controllo con `;`): `git add` dei file del modulo, poi
    `git commit -m "feat: <cosa fa il modulo, in inglese>"`. Mai push.
