# ORD-31 — Esame del primo ciclo: voto finale, lode, alunni con PEI o PDP, verbali

- Priorità: P1
- Area: Esami › Primo ciclo
- Livello: difficile
- Chi: —
- File: il modulo nuovo apps/api/src/exams (nuovo, nato in ORD-12), le colonne carta o registro
  `paperRecordColumns()` in `packages/db/src/schema/columns.ts` con `apps/api/src/common/paper-records.ts`,
  i verbali come in `apps/api/src/scrutiny/`, i piani in `packages/domain/src/student-plans.ts`, la stampa
  `apps/web/src/components/print-sheet.tsx`
- Esempio: i verbali dello scrutinio (gruppo `SCRUTINY_MINUTES` di `apps/api/src/school-settings/criteria.ts`)
- Controllo: test di dominio sul voto finale (arrotondamento, lode), test RLS, e2e dell'API e della
  webapp con `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. Parte seconda dell'esame del primo ciclo (D.Lgs.
62/2017, art. 8, e DM 741/2017), divisa da ORD-13 perché troppo grande. Dopo ORD-13.

Fatto quando:

1. **Voto finale**: una funzione di dominio lo calcola dal voto di ammissione e dai voti delle prove, con
   l'arrotondamento e la lode (all'unanimità) come da norma; la regola esatta e le novità per il 2026/27
   si verificano in ORD-30 prima di scriverla.
2. **Alunni con PEI o PDP**: prove differenziate dove il piano le prevede, e l'attestato di credito
   formativo per chi non sostiene l'esame (D.Lgs. 62/2017, art. 11; da verificare, ORD-30).
3. **Verbali e tabellone** dell'esame, firmati, in registro o su carta con `paperRecordColumns()` e il
   foglio stampabile; i testi del verbale sono un modello della scuola con un valore iniziale.
4. Un voto finale deliberato si annulla con motivo, autore e data, mai cancellato; tutto in `audit_log`.
