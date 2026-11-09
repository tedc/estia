# FUP-2 — Ore per materia nel tabellone e nelle proposte dello scrutinio

- Priorità: P1
- Area: Scrutini (REG-9)
- Livello: media
- Chi: —
- File: `apps/api/src/scrutiny/outcomes.service.ts` (`GET scrutinies/:id/board`), `apps/api/src/scrutiny/scrutiny.service.ts`, `packages/contracts/src/scrutiny.ts`, `apps/web/src/app/(app)/classi/[id]/scrutinio/page.tsx`
- Esempio: `subjectAbsenceCount` in `apps/api/src/subject-absences/subject-absences.ts`, già usata per la pagella in `outcomes.service.ts`
- Controllo: un e2e dell'API e un test del dominio, poi `pnpm check`
- Fatto quando: Nel tabellone e nella riga di proposta di ogni materia lo scrutinio mostra le ore di assenza dello studente nella materia, del periodo o dell'anno per lo scrutinio finale. La risposta aggiunge campi facoltativi `absentMinutes` a `scrutinies/:id` e `scrutinies/:id/board`; la scuola sceglie se mostrarle con una voce nel gruppo `SUBJECT_ABSENCES` (valore iniziale: come la pagella). Il tabellone pubblicato alle famiglie (SCR-3) non le mostra.

Aperto da REG-9 (8/11).
