# FUP-1 — Ore di assenza per materia viste da famiglie e studenti

- Priorità: P1
- Area: Registro (REG-9)
- Livello: media
- Chi: —
- File: `apps/api/src/subject-absences/subject-absences.service.ts` (oggi 403 `staff_only`), `apps/api/src/school-settings/criteria.ts` (`SUBJECT_ABSENCES`), `apps/web/src/app/(app)/famiglia/[sid]/assenze/page.tsx`, `apps/web/src/app/(app)/segreteria/parametri/page.tsx`
- Esempio: `apps/web/src/app/(app)/studenti/[id]/subject-absences-block.tsx` (il blocco del docente); `apps/api/src/common/guardians.ts` per chi può leggere lo studente
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: `GET students/:id/subject-absences` risponde anche al genitore con tutela e allo studente stesso quando la scuola lo sceglie, nel rispetto delle scelte dello studente maggiorenne (FAM-1); colonna di `schools` nel gruppo `SUBJECT_ABSENCES` (valore iniziale: spento), blocco in Parametri, modifica in `audit_log`. La pagina delle assenze della famiglia mostra per ogni materia le ore perse e le ore di lezione, con la stessa soglia dell'ora persa in parte usata dal docente.

Aperto da REG-9 (8/11): famiglie e studenti ricevono 403 `staff_only`.
