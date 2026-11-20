# DOC-18 — I modelli iniziali che il registro offre a ogni scuola

- Priorità: P1
- Area: Documenti › Modelli iniziali
- Livello: media
- Chi: —
- File: i modelli di oggi in `packages/domain/src/documents.ts` (`MAY_15_SECTIONS`) e
  `packages/domain/src/student-plans.ts` (`PLAN_SECTIONS`), i valori iniziali delle impostazioni in
  `apps/api/src/school-settings/criteria.ts`
- Esempio: il modello del verbale di scrutinio con un testo iniziale che la scuola cambia (CONF-10)
- Controllo: test del dominio (ogni modello iniziale passa la validazione di DOC-1 e usa solo fonti di DOC-2), poi
  `pnpm check`

Deciso dall'umano il 20/11: ogni documento fatto a mano va automatizzato, per ogni ordine di scuola. La scuola non
deve partire da zero: il registro offre modelli iniziali, che la scuola copia e cambia.

Fatto quando:

1. **Un catalogo di modelli iniziali** nel dominio (packages/domain/src/document-defaults.ts, nuovo), ognuno con
   ordini di scuola, ambito, sezioni, campi, fonti e scelte iniziali del percorso. Primo elenco:
   - piano di lavoro (primaria, secondaria di primo e di secondo grado), programmazione di sezione (infanzia);
   - programmazione di team (primaria), programmazione coordinata di classe;
   - programma svolto, relazione finale disciplinare, relazione coordinata, documento del 15 maggio;
   - documento di passaggio fra ordini (infanzia → primaria, primaria → secondaria; lo usano ORD-21 e ORD-7);
   - scheda iniziale di progetto, relazione e rendiconto del progetto, monitoraggio;
   - richiesta di uscita, relazione a consuntivo dell'uscita;
   - relazione finale della funzione strumentale o del referente.
2. **Copia, non legame**: la scuola che usa un modello iniziale ne fa una copia sua; un aggiornamento del
   registro non cambia i modelli già copiati (si propone come novità).
3. **Nessun testo normativo inventato**: dove un modello cita una norma, la cita solo se verificata (DOC-22);
   altrimenti nessun riferimento.
4. Ogni modello ha un esempio compilato con dati inventati, usato nell'anteprima e nei test.
