# HYB-1 — Mattoni comuni dei flussi ibridi: canale scelto dalla scuola e foglio stampabile

- Priorità: P1
- Area: Scelte della scuola (regola dell'8/11: ogni flusso è ibrido, carta e registro)
- Livello: media
- Chi: —
- File: `packages/domain/src/substitution-signatures.ts` (da SUB-7: `SIGNATURE_CHANNELS`, `inRegister`, `onPaper`), un modulo nuovo `packages/domain/src/paper-or-register.ts`, `packages/domain/src/index.ts`, un componente nuovo `apps/web/src/components/print-sheet.tsx`, `apps/web/src/app/globals.css` (regole `@media print`, classe `no-print`)
- Esempio: il foglio firme delle supplenze `apps/web/src/app/(app)/segreteria/supplenze/signature-sheet.ts` e la sua stampa in `apps/web/src/app/(app)/segreteria/supplenze/page.tsx`; l'elenco di evacuazione stampabile `apps/web/src/app/(app)/classi/[id]/evacuazione/page.tsx`
- Controllo: test del dominio (`paper-or-register.test.ts`), test del componente con `vitest` nella webapp, poi `pnpm check`
- Fatto quando: le schede HYB-2…HYB-11 hanno due pezzi in comune e oggi esistono solo dentro le supplenze. (1) Nel dominio un tipo generale `ActChannel` = `register` | `paper` | `both` con `inRegister`/`onPaper` e una funzione `actProgress(trace, channel)` che dice se l'atto è fatto, dove (`register` o `paper`) e se il registro deve ancora chiederlo; `substitution-signatures.ts` la riusa senza cambiare il proprio comportamento (i suoi test restano verdi). (2) Nella webapp un componente `PrintSheet` (intestazione della scuola, titolo, data, tabella con colonna «Firma» facoltativa, righe già firmate nel registro segnate «firmato nel registro il …», piè di pagina con la data di stampa) che si stampa su una pagina A4 con `window.print()`, `lang="it"`, contrasto AA. Nessuna migrazione: le tabelle restano per flusso, ciascuna nella sua scheda.

Trovata dalla revisione dell'8/11 dei flussi ibridi carta/registro (regola dell'umano: ogni atto si fa nel registro o su carta, la segreteria registra la carta firmata con autore e data, annullabile con motivo, scansione facoltativa; la scuola sceglie quali forme usa).

Prima di cominciare leggi `docs/tasks/SUB-7.md`: è il primo flusso ibrido fatto, le altre schede seguono la stessa forma.

Fatto il 8/11: `ActChannel`, `actProgress`, `checkPaperRecord`, `actChannelOf` in `packages/domain/src/paper-or-register.ts` (SUB-7 ci poggia, test invariati); `ActChannelSchema`, `PaperRecordSchema`, `ActProgressSchema` nei contratti; `paperRecordColumns()` e `standingRecordIndex()` in `packages/db/src/schema/columns.ts` (stesso SQL di 0192, controllato da `paper-records.test.ts`); `apps/api/src/common/paper-records.ts` per leggere, rifiutare e annullare le registrazioni su carta; `PrintSheet`/`PrintPage` in `apps/web/src/components/print-sheet.tsx` (A4, `lang="it"`), usati dal foglio firme delle supplenze; ricetta «Rendere ibrido un flusso» in `docs/contributing.md`. Nessuna migrazione.
