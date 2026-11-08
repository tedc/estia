# TXT-3 — Comodato d'uso dei libri e contributi

- Priorità: P2
- Area: Libri di testo
- Livello: difficile (migrazione)
- Chi: —
- File: `apps/api/src/textbooks/`; regole in `packages/domain/src/textbooks.ts`
- Esempio: le prenotazioni delle risorse (`apps/api/src/resources/`) per copie e prestiti
- Controllo: i test di `textbooks`, poi `pnpm check`
- Fatto quando: la scuola registra le copie in comodato (ISBN, inventario, stato), le domande delle
  famiglie con i criteri deliberati (graduatoria per ISEE o altro, da verificare), le consegne e le
  restituzioni con lo stato della copia; la famiglia vede cosa ha in prestito e quando lo rende;
  i contributi o buoni libro ricevuti si registrano per studente

Fatto il 8/11: copie in comodato (ISBN, inventario, stato), domande delle famiglie in graduatoria con i criteri della scuola (`GET`/`POST school/textbook-loan-settings`: ordine dei criteri, soglia ISEE, giorno di restituzione), consegne e restituzioni con lo stato, contributi e buoni libri per studente; pagine `apps/web/src/app/(app)/libri/comodato/page.tsx` e `apps/web/src/app/(app)/famiglia/[sid]/comodato/page.tsx`; la migrazione la scrive chi integra.
