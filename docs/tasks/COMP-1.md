# COMP-1 — Budget del MOF: fondo d'istituto e voci, con la contrattazione

- Priorità: P1
- Area: Segreteria digitale › Compensi accessori
- Livello: difficile (migrazione, denaro)
- Chi: —
- File: un modulo nuovo `compensation` in `apps/api/src`; regole in `packages/domain/src/` (un file nuovo `compensation.ts`)
- Esempio: i tetti di spesa dei libri (`packages/domain/src/textbooks.ts`, importi in centesimi)
- Controllo: `pnpm --filter @registro/domain test`, i test del modulo, poi `pnpm check`
- Fatto quando: il DSGA registra per l'anno le assegnazioni del MOF (fondo d'istituto, funzioni
  strumentali, incarichi specifici ATA, ore eccedenti, attività complementari di educazione fisica,
  aree a rischio, …) in lordo dipendente con il calcolo del lordo Stato; registra la ripartizione
  della contrattazione integrativa d'istituto per attività e figure (ore o forfait, tariffa oraria);
  in ogni momento vede impegnato (nomine accettate), liquidato e disponibile per voce; il budget non
  si supera senza una variazione motivata

Importi in centesimi, mai numeri decimali. **Da verificare** con un DSGA: le voci del MOF, le tariffe
orarie del CCNL in vigore e il coefficiente tra lordo dipendente e lordo Stato.
