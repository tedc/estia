# packages/test-paper (L0)

Le regole di una prova scritta, pure: le usa lo strumento «Verifica» (`apps/verifica`) e potrà
usarle il registro. Nessuna dipendenza, nemmeno i built-in di Node: gira nel browser
(`pnpm layers`, regola `test-paper-is-pure`). Sorgente TypeScript, compilato da chi lo usa.

| File                | Che cosa                                                                                     |
|---------------------|----------------------------------------------------------------------------------------------|
| `src/model.ts`      | la prova: intestazione, sezioni, sette tipi di esercizio, impaginazione per DSA, `nextId`    |
| `src/points.ts`     | punti per esercizio e per prova, lacune `[[parola\|altra]]`, `problemsOf` (che cosa manca)   |
| `src/grading.ts`    | dai punti al voto: linea per la sufficienza o fasce; `writeGrade` scrive «6½», «7-»          |
| `src/versions.ts`   | fila A e B (ordine con un seme: la stessa prova stampa sempre uguale), versione semplificata |
| `src/correction.ts` | elaborati numerati senza nomi, conto delle risposte chiuse, punti a mano per le aperte       |
| `src/formula.ts`    | il piccolo LaTeX delle formule in un albero (l'app lo disegna in MathML); `**grassetto**`    |
| `src/parse.ts`      | lettura di un file scritto a mano: ogni campo controllato, mai un'eccezione                  |
| `src/sample.ts`     | la verifica d'esempio, inventata                                                             |

## Regole

- **Niente nomi**: un elaborato è «Elaborato 3»; i nomi restano nell'app, solo nella pagina.
- **Niente scelte della scuola fisse**: fasce, linea e scala sono dati (`STARTING_*` sono solo
  valori iniziali che il docente o il registro cambiano).
- **I voti si scrivono come li legge il registro**: un test rilegge ogni voto di `writeGrade` con
  `parseGrade` di `packages/domain` (solo nei test: il pacchetto resta senza dipendenze).
- Un campo nuovo della prova: in `model.ts`, in `parse.ts`, e una versione nuova del file di
  «Verifica» con la sua migrazione (`apps/verifica/src/work.ts`).
- Test: `pnpm --filter @registro/test-paper test`.
