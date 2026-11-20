# ORD-24 — CPIA: il Patto formativo individuale

- Priorità: P2
- Area: Studenti › Piani; Istruzione degli adulti
- Livello: difficile
- Chi: —
- File: `STUDENT_PLAN_KINDS` in `packages/domain/src/vocabulary.ts` (oggi `pfi` è il progetto formativo
  dei professionali), `packages/domain/src/student-plans.ts`, `packages/db/src/schema/student-plans.ts`, la
  pagina `apps/web/src/app/(app)/pfi/page.tsx`
- Esempio: il piano `pfi` dei professionali in `packages/domain/src/student-plans.ts`
- Controllo: test di dominio, test RLS, e2e dell'API e della webapp con `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. Nel CPIA il Patto formativo individuale (DPR
263/2012) definisce il percorso personalizzato e il riconoscimento dei crediti. È un atto diverso dal
progetto formativo dei professionali: non si riusa `pfi`. Dopo ORD-23.

Fatto quando:

1. In coda a `STUDENT_PLAN_KINDS` un tipo nuovo per il **Patto formativo degli adulti**.
2. **La commissione** per il patto è un organo (ORD-16) con i suoi membri.
3. **Crediti**: riconoscimento in tre fasi (identificazione, valutazione, attestazione) con le ore
   riconosciute e il monte ore personale che ne risulta; il tetto dei crediti è da verificare (ORD-30).
4. **Firme**: l'adulto, la commissione, il dirigente; in registro o su carta.
5. **La scadenza** di definizione del patto è un parametro (valore iniziale da verificare, ORD-30).
6. La validità del percorso usa la quota del CPIA sul monte ore del patto (ORD-6).
