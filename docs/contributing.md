# Contribuire

Benvenuto. Prima di scrivere codice leggi `AGENTS.md` (vale anche per le persone): regole d'oro,
livelli e checklist finale.

## Flusso

1. Scegli una scheda da `docs/gaps.md` e scrivi il tuo nome e la data nella riga «Chi».
2. Ramo dal `main`: `feat/<cosa>`, `fix/<cosa>`.
3. Commit piccoli e convenzionali (`feat(api): add grades endpoint`).
4. `pnpm check` verde, poi pull request con: cosa cambia, perché, come l'hai provato.
5. Aggiorna `docs/devlog.md`, e `docs/decisions.md` se hai preso una decisione.

## Ricette

Le stesse ricette, passo per passo, come comandi per OpenCode e Claude Code in `.opencode/commands/`: `/prendi-compito` (una scheda di `docs/gaps.md`), `/modulo-api` (un modulo API completo), `/nuova-tabella`, `/check`, `/handoff`.

### Aggiungere una regola di dominio

1. File in `packages/domain/src/<area>.ts`: funzioni pure, nessun import esterno.
2. Esportala da `packages/domain/src/index.ts`.
3. Test accanto (`<area>.test.ts`) con i casi limite.
4. Se la regola dipende da una scelta della scuola (come il valore di «+»), è un parametro,
   mai una costante.

### Aggiungere una tabella con dati di scuola

1. Schema in `packages/db/src/schema/<area>.ts` che parte da `tenantColumns()`, con
   `tenantKey()` e `sameSchool()` per ogni riferimento; se è un atto del registro, aggiungi
   `cancellationColumns()`. Esportalo da `packages/db/src/schema/index.ts`.
2. `pnpm --filter @registro/db db:generate --name <area>` e rileggi l'SQL.
3. Migrazione `--custom`: `SELECT registro_enable_tenant_rls('<tabella>')`, grant minimi e,
   per un atto, il trigger `guard_cancellation` (modello: `packages/db/drizzle/0003_core_rls.sql`).
4. `pnpm --filter @registro/db test`: i controlli generali di `packages/db/src/core-model.test.ts`
   falliscono se manca la RLS; aggiungi lì i casi specifici della tabella.
5. Aggiorna `docs/data-model.md`.

### Rendere ibrido un flusso (carta e registro)

Modello: le supplenze (SUB-7, `docs/tasks/SUB-7.md`), sopra i mattoni di HYB-1.

1. **La scelta della scuola**: una colonna `text` di `schools` per passo (valore iniziale `both`,
   o quello che il flusso faceva prima), letta con `actChannelOf` in un gruppo di
   `apps/api/src/school-settings/criteria.ts`, schema con `ActChannelSchema`, blocco nella pagina
   del flusso.
2. **La carta firmata**: una tabella per flusso con `paperRecordColumns()` e
   `standingRecordIndex()` di `packages/db/src/schema/columns.ts`; nell'API
   `standingPaperRecords`, `requirePaperRecord` (con `checkPaperRecord` del dominio) e
   `cancelStandingPaperRecord` di `apps/api/src/common/paper-records.ts`; azione in `audit_log`.
3. **Lo stato**: `actProgress(trace, channel)` per ogni atto; la risposta usa `PaperRecordSchema` e
   `ActProgressSchema` di `packages/contracts/src/paper-or-register.ts`.
4. **Il foglio**: `PrintSheet` e `PrintPage` di `apps/web/src/components/print-sheet.tsx`, con
   `signedInRegisterText` sulle righe già fatte nel registro e senza colonna «Firma» se la scuola
   usa solo il registro; la scansione del foglio è un allegato facoltativo.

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
