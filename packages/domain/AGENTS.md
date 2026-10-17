# packages/domain (L0)

Regole del registro, pure: niente framework, niente database, niente altri pacchetti. Solo
built-in di Node (`pnpm layers` lo impone).

- Una regola che dipende da una scelta della scuola riceve la scelta come parametro
  (esempio: `GradeScale` in `src/grades.ts`). Mai costanti «come fanno quasi tutti».
- Gli input sbagliati non lanciano eccezioni: restituiscono un risultato con il motivo
  (`GradeParseResult`), così l'interfaccia può spiegarlo al docente.
- Un numero incerto è `null`, non una stima (`weightedAverage` senza voti validi → `null`).
- Prefissi degli id in `src/ids.ts`: si aggiungono, non si rinominano (sono API pubblica).

Test: `pnpm --filter @registro/domain test`. Ricetta: `docs/contributing.md` › Aggiungere una
regola di dominio.
