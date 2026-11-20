# ORD-17 — Account degli alunni secondo l'età e l'ordine; uscita autonoma

- Priorità: P1
- Area: Accesso › Studenti; Famiglie
- Livello: difficile
- Chi: —
- File: i metodi d'accesso per ruolo in `packages/domain/src/sign-in.ts`, `adulthoodDate` e
  `DEFAULT_GUARDIAN_POLICY` in `packages/domain/src/guardianship.ts`, le famiglie in `apps/api/src/families/`,
  `docs/auth.md`, `docs/compliance/`
- Esempio: `adulthoodDate(birthDate, age)` in `packages/domain/src/guardianship.ts`, che accetta già l'età
- Controllo: test di dominio sulle età, e2e dell'API (un alunno di primaria non entra), poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. Un bambino di 6 anni non deve avere un account. Sotto i
14 anni il consenso al trattamento dei dati per i servizi online spetta ai genitori (D.Lgs. 196/2003,
art. 2-quinquies). Un adulto del CPIA non ha famiglia nel registro. Dopo ORD-3.

Fatto quando:

1. **Da che età un alunno ha l'account** è un parametro per ordine: valore iniziale nessun account per
   infanzia e primaria, la scelta della scuola per la media, come oggi per le superiori.
2. **CPIA**: l'adulto ha il suo account; la famiglia c'è solo per i minorenni.
3. **Uscita autonoma** sotto i 14 anni (DL 148/2017, art. 19-bis): l'autorizzazione dei genitori è un
   atto della famiglia, in registro o su carta, revocabile, e la portineria la vede.
4. Le schermate della famiglia mostrano **ciò che vale per l'ordine** (giudizi o voti, niente PCTO né
   credito dove non ci sono).
5. Le regole nuove sono scritte in `docs/auth.md`.
