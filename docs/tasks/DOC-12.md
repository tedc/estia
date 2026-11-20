# DOC-12 — Progetti del PTOF: scheda iniziale, budget e collegamento al MOF

- Priorità: P1
- Area: Documenti › Progetti
- Livello: difficile
- Chi: —
- File: fondi, voci, incarichi e rendiconti in `packages/db/src/schema/compensation.ts` (`compensation_funds`,
  `compensation_lines`, `staff_appointments`, `appointment_reports`), `apps/api/src/compensation/reports.service.ts`
  (COMP-4), i tipi delle ore a disposizione (`availability_types`, fra cui «progetto») in
  `packages/db/src/schema/staff.ts`, le delibere in `packages/db/src/schema/deliberations.ts`, le pagine `apps/web/src/app/(app)/segreteria/mof`
- Esempio: il rendiconto precompilato con le ore che il registro conosce (COMP-4, FUP-74)
- Controllo: test RLS, e2e dell'API (scheda → delibera → incarichi, progetto annullato con motivo) e
  della webapp con `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: tra i documenti da automatizzare ci sono i progetti. Oggi il referente compila una
scheda .docx con la scheda finanziaria, la manda alla funzione strumentale e al DSGA, e a giugno manda via email
la relazione con il foglio firme. Il registro conosce già fondi, incarichi e ore.

Fatto quando:

1. **Progetto come ambito** dei modelli (DOC-1): tabella nuova con RLS (titolo, referente, classi o gruppi,
   anno, stato), creata dalla scheda iniziale. Un progetto si chiude o si annulla con motivo, autore e data;
   non si cancella.
2. **Scheda iniziale dal modello** della scuola (valore iniziale: obiettivi, priorità del RAV e del PdM,
   destinatari, tempi, metodologie, verifica), con la **scheda finanziaria** in tabella: fonte del
   finanziamento, ore di docenti interni, esperti, materiali, totale calcolato.
3. **Collegata al MOF**: approvato il progetto, le ore diventano voci e incarichi di `compensation`, senza
   ricopiarle. La delibera del collegio si collega con DOC-5.
4. **Carta**: la scheda si stampa e si consegna anche su carta, come ogni modello (DOC-6).
5. Presenze, relazione finale, rendiconto e monitoraggio del progetto: non qui, in DOC-24.
