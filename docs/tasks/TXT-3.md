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
