# TOOL-1 — Il generatore dell'orario come strumento a sé

- Priorità: P1
- Area: Strumenti separati (`docs/plans/2026-11-18-strumenti-separati.md`), Orario › Generatore
- Livello: difficile
- Chi: —
- File: il motore `packages/domain/src/timetable-solver.ts` (con `timetable-planning.ts` e `timetable-wishes.ts`); una pagina nuova della web che non chiede l'accesso al registro; l'accesso dei client `packages/domain/src/client-access.ts` e `apps/api/src/client-access/`
- Esempio: il compositore `tools/verifiche` (salva nel browser, esporta un `.json` versionato, «Collega il registro» con PKCE); l'import ed export di ORA-7 (`docs/tasks/ORA-7.md`)
- Controllo: test di dominio sul giro file → orario → file con dati inventati, un e2e della pagina senza accesso, poi `pnpm check`
- Fatto quando: chiunque apre il generatore senza un account del registro: inserisce o **importa** classi, docenti, materie, cattedre e vincoli (il file `.json` del generatore, versionato come il formato «verifiche/prova» del compositore, e i fogli di ORA-7), genera, ritocca e **esporta**; tutto resta nel browser. Se la scuola usa il registro, «Collega il registro» con un client OAuth della scuola (scope nuovi in `CLIENT_SCOPES`, per esempio `timetable_inputs.read` e `timetable_drafts.write`) legge i dati e manda una **bozza**: l'orario diventa vigente solo quando la presidenza lo approva nel registro, come oggi.

Il motore resta uno: la pagina a sé e `/segreteria/orario/generatore` chiamano le stesse funzioni.
Si fa dopo ORA-7 (gli stessi lettori e scrittori di file).
