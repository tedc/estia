# PLAN-8 — Progetto formativo personalizzato degli studenti-atleti

- Priorità: P1
- Area: Piani personalizzati
- Livello: difficile
- Chi: —
- Fatto il 8/11: tipo `pfp`, `student_athletes` con tutor scolastico e sportivo, `/studenti-atleti`, motivo sportivo della giustificazione e scelte della scuola in Parametri (migrazioni 0250-0252; il modulo della famiglia offre i motivi che dice l'API, `GET students/:id/justification-motives`).
- File: `packages/contracts/src/student-plans.ts` e `packages/domain/src/vocabulary.ts` (valore
  nuovo `pfp` in `STUDENT_PLAN_KINDS`), una migrazione che aggiunge il valore all'enum
  `student_plan_kind`, `apps/api/src/student-plans/`, `apps/web/src/components/plan-view.tsx`
- Esempio: il PFI, che ha già tutor, versioni, approvazione del consiglio di classe e firma della
  famiglia (`apps/api/src/student-plans/plan-cycle.service.ts`, `apps/web/src/app/(app)/pfi`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/student-plans`, poi `pnpm check`
- Fatto quando: il consiglio di classe scrive e approva un PFP per uno studente-atleta, con tutor
  scolastico, tutor sportivo esterno (nome e società, senza accesso al registro), disciplina e
  livello, misure (assenze per gare e allenamenti, verifiche programmate, didattica a distanza),
  e la famiglia lo firma; l'elenco degli studenti-atleti si legge come quello dei tutorati PFI;
  le assenze per gara si giustificano con un motivo dedicato

Perché vuole una migrazione: l'enum `student_plan_kind` è un tipo di Postgres; si aggiunge un
valore (`ALTER TYPE … ADD VALUE`), si rispetta la regola delle migrazioni solo additive.

Fonte normativa (da verificare con il DS e la nota ministeriale dell'anno in corso): programma
sperimentale «Studenti-atleti di alto livello» (DM 279/2018, rinnovato ogni anno con nota del
Ministero); il PFP lo approva il consiglio di classe, lo firmano scuola, famiglia e tutor sportivo;
i requisiti sportivi (livello, federazione) li fissa la nota. Il caricamento sulla piattaforma
ministeriale resta fuori dal registro.
