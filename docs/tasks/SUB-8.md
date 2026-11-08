# SUB-8 — Supplenze: quello che SUB-6 ha lasciato aperto

- Priorità: P2
- Area: Personale › Supplenze dell'ultimo minuto
- Livello: difficile
- Chi: —
- Fatto il 8/11: avviso di annullamento alle famiglie, avviso anche da `POST class-events`, chi anticipa
  firma la propria materia o come supplente (`anticipationSignature` in `GET/POST school/cover-options-settings`),
  e2e dell'API (`apps/api/src/cover/sub-8.e2e.test.ts`) e della webapp (migrazione da generare: vedi INTEGRATION-NOTES).
- File: `apps/api/src/cover/cover.service.ts`, `apps/api/src/class-events/class-changes.ts`,
  `apps/api/src/class-events/class-events.service.ts`, `apps/api/src/register/register.service.ts`,
  `apps/web/src/app/(app)/segreteria/supplenze/page.tsx`, `apps/web/e2e/admin.e2e.ts`
- Esempio: SUB-6 (`docs/tasks/SUB-6.md`, `apps/api/src/cover/sub-6.e2e.test.ts`)
- Controllo: e2e dell'API e della webapp, poi `pnpm check`

Dalla sezione «Resta aperto» di SUB-6 (8/11). Fatto quando:

1. **Avviso di annullamento**: quando un'entrata posticipata o un'uscita anticipata decisa dal cruscotto
   si annulla, famiglie e studenti ricevono una notifica che lo dice (con presa visione, come l'avviso),
   se la scuola ha scelto di avvisare le famiglie.
2. **La propria materia nell'ora anticipata**: chi anticipa la sua ultima ora firma, nell'ora
   anticipata, la propria materia (non come supplente); la firma come supplente resta possibile se la
   scuola la preferisce (scelta della scuola, valore iniziale: la propria materia).
3. **Avviso anche da `POST class-events`**: un'entrata posticipata o un'uscita anticipata segnata
   dall'elenco delle uscite della classe, non dal cruscotto, manda lo stesso avviso alle famiglie (con
   la stessa scelta della scuola).
4. **E2e della webapp** per «Senza supplente» e «Ore senza supplente» nella pagina delle supplenze.

Restano all'umano (non in questa scheda): se servono permessi firmati per un'uscita anticipata decisa
la mattina, e se le presenze dei singoli studenti devono mostrare l'entrata o l'uscita della classe.
