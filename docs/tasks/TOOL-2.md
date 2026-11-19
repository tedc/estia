# TOOL-2 — «Supplenze»: il cruscotto da solo o con il registro

- Priorità: P1
- Area: Strumenti separati (`docs/plans/2026-11-18-strumenti-separati.md`)
- Livello: difficile
- Chi: —
- File: il motore `packages/domain/src/cover.ts` (`rankCandidates`, `coverReasons`, `contestedHours`); l'app nuova apps/supplenze (nuova); nel registro `apps/api/src/cover/` e le rotte `/client/…`
- Esempio: il cruscotto del registro (`/segreteria/supplenze`) con i criteri e i tipi di ora della scuola
- Controllo: test di dominio sullo stesso caso dal file e dal registro (stesso risultato), e2e dell'app da sola e collegata, poi `pnpm check`

Fatto quando: una referente apre apps/supplenze (nuova) senza il registro, **importa** orario, docenti, ore a
disposizione, criteri e assenze del giorno da file (CSV dell'orario come `TIMETABLE_COLUMNS` e un JSON con
versione), vede le ore da coprire e i candidati in ordine con i motivi, sceglie, stampa ed **esporta** il
foglio firme; tutto resta nel browser. Con il registro, «Collega il registro» (scope per leggere orario e
assenze del personale e mandare **proposte** di supplenza): la nomina la fa una persona nel registro.
Lo stesso motore del registro, con i criteri della scuola come parametro; `teachers-table` non si usa.

Aspetto e gesti di `teachers-table` (la tabella del giorno della referente), guardato come riferimento;
codice nuovo. Da solo salva anche nel Google Drive (TOOL-0). Il foglio del giorno per i collaboratori
scolastici è SUB-9.
