# FUP-76 — Ore di assenza per materia: che cosa conta

- Priorità: P2
- Area: Registro (REG-9)
- Livello: media
- Chi: —
- File: `packages/domain/src/subject-absences.ts`, `apps/api/src/subject-absences/subject-absences.service.ts`, `apps/api/src/school-settings/criteria.ts` (`SUBJECT_ABSENCES`), `apps/web/src/app/(app)/segreteria/parametri/page.tsx`
- Esempio: `DEFAULT_SUBJECT_ABSENCE_OPTIONS` e la soglia dell'ora persa in parte
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Voci di `SUBJECT_ABSENCES`, con i valori iniziali uguali a oggi: se i giorni di sospensione senza assenza registrata contano; se un'assenza oraria conta anche fuori dalla sua ora; se le ore firmate solo su carta (HYB-11) contano come tenute; se la pagella finale conta tutto l'anno o l'ultimo periodo. Da quanti minuti l'ora persa in parte vale intera è già una scelta della scuola.

Aperto da REG-9 (9/11), punti «da confermare» con il collegio docenti che si possono rendere parametri.
