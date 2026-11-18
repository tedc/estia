# TOOL-2 — Il cruscotto delle supplenze come strumento a sé

- Priorità: P1
- Area: Strumenti separati (`docs/plans/2026-11-18-strumenti-separati.md`), Personale › Supplenze
- Livello: difficile
- Chi: —
- File: il motore `packages/domain/src/cover.ts` (`rankCandidates`, `coverReasons`, `contestedHours`); il cruscotto `apps/api/src/cover/` e `/segreteria/supplenze`; una pagina nuova della web che non chiede l'accesso al registro
- Esempio: il compositore `tools/verifiche` per salvataggio e file; i criteri della scuola `COVER` in `apps/api/src/school-settings/criteria.ts`
- Controllo: test di dominio sullo stesso caso dal file e dal registro (stesso risultato), un e2e della pagina senza accesso, poi `pnpm check`
- Fatto quando: una referente apre il cruscotto senza il registro, **importa** orario, docenti, disponibilità e assenze del giorno da file (CSV `classe;giorno;ora;materia;docente` come `TIMETABLE_COLUMNS`, più un `.json` versionato con disponibilità e criteri), vede le ore da coprire e i candidati in ordine con i motivi, sceglie ed **esporta** il foglio delle supplenze; tutto resta nel browser. Con il registro, «Collega il registro» (client OAuth della scuola, scope nuovi per leggere orario e assenze del personale e mandare **proposte** di supplenza) e la nomina la fa una persona nel registro.

Lo stesso motore del cruscotto del registro, con i criteri della scuola come parametro. `teachers-table`
resta della referente: non si modifica né si copia (solo lettura, `memory/current-task.md`); se un
giorno diventa un repository, si valuta di collegarlo allo stesso modo.
