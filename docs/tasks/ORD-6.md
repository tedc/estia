# ORD-6 — Validità dell'anno e ore obbligatorie secondo l'ordine

- Priorità: P1
- Area: Registro › Frequenza; Ore obbligatorie
- Livello: difficile
- Chi: —
- File: la quota fissa di tre quarti in `packages/domain/src/attendance.ts`, `apps/api/src/students/validity.ts`,
  le ore richieste in `packages/domain/src/mandatory-hours.ts` e
  `apps/api/src/mandatory-hours/mandatory-hours.service.ts`, il gruppo `HOURS` di
  `apps/api/src/school-settings/criteria.ts`
- Esempio: `attendanceValidity` in `packages/domain/src/attendance.ts` con i suoi test
- Controllo: test di dominio per ogni ordine, e2e dell'API, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. Oggi una primaria vedrebbe alunni «a rischio anno non
valido» e 30 ore di orientamento mancanti. Dopo ORD-3.

Fatto quando:

1. La **quota di frequenza** viene dalle regole dell'ordine: tre quarti del monte ore personalizzato
   per la media (D.Lgs. 62/2017, art. 5) e per le superiori (DPR 122/2009, art. 14); nessuna per
   primaria e infanzia, dove l'anno è sempre valido; per il CPIA la quota sul percorso del Patto
   formativo (il 70% è da verificare, ORD-30).
2. Con «nessuna validità» il registro **non mostra avvisi** di rischio né il conto delle ore mancanti.
3. **Educazione civica**: ore richieste per ogni ordine del primo e del secondo ciclo, non all'infanzia.
4. **Orientamento** (DM 328/2022): ore per media e superiori, nessuna per primaria e infanzia;
   l'ambito esatto è da verificare (ORD-30).
5. Le deroghe deliberate dal collegio restano come oggi, per ordine.
