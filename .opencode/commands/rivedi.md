---
description: Rivede le modifiche non committate (o l'ultimo commit) prima di chiudere una scheda
---
Rivedi il lavoro fatto su questa scheda: $ARGUMENTS

Guarda `git diff` (o `git show HEAD` se è già committato) e la scheda in `docs/tasks/`. Controlla,
in quest'ordine, e per ogni problema indica file, riga e correzione:

1. **Regole d'oro** di `AGENTS.md` § 3: dati di una scuola solo in `withTenant()`, tabella nuova
   con RLS e test in `packages/db/src/rls.test.ts`, atti annullati e mai cancellati, audit nella
   stessa transazione, niente logica nella web o nei controller.
2. **Permessi**: ogni rotta controlla i ruoli effettivi; un ruolo non vede dati che non deve
   (tutore escluso dal giudice, PEI/PDP, note sanitarie, provvedimenti).
3. **Migrazioni**: solo additive, SQL letto, un valore di enum aggiunto si usa solo dopo
   (`docs/decisions.md`, 21/10, «Migrazioni»).
4. **Contratti**: si aggiungono campi e valori, non si rinominano; codici di errore stabili.
5. **Web**: WCAG 2.1 AA, stati vuoti ed errori che dicono cosa fare, testi in italiano semplice.
6. **Test**: il criterio «Fatto quando» è provato da un test, non solo dichiarato.
7. **Dati**: niente dati reali, `.env` o chiavi nel diff.

Correggi tu i problemi piccoli; per quelli grandi spiega cosa fare. Chiudi con `pnpm check`.
