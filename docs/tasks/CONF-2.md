# CONF-2 — Soglia di allerta per le assenze

- Priorità: P2
- Area: Scelte della scuola (decisione dell'8/11: niente di fisso nel codice)
- Livello: facile
- Chi: —
- File: `DEFAULT_ATTENDANCE_OPTIONS.warningShare` in `packages/domain/src/attendance.ts`, `apps/api/src/students/validity.ts`, `apps/api/src/school-settings/criteria.ts`, la schermata dei parametri
- Esempio: il gruppo `RISK` di `criteria.ts`; il cruscotto delle supplenze configurabile (`COVER` in `apps/api/src/school-settings/criteria.ts`, `rankCandidates` in `packages/domain/src/cover.ts`)
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: la quota di assenze oltre cui uno studente è «a rischio» è fissa a 0,8 del massimo; alimenta il cruscotto del docente, la famiglia e le statistiche. Colonna `schools.attendance_warning_share` (numeric, fra 0 e 1, predefinito 0,80) nel gruppo `RISK`, letta e passata come secondo argomento in `validity.ts`. I 3/4 di frequenza restano una costante: sono di legge (DPR 122/2009 art. 14 c. 7). La presidenza la cambia da una schermata, ogni modifica finisce in `audit_log`.

Trovata dalla revisione dell'8/11 delle scelte della scuola fisse nel codice (`docs/decisions.md`).

Fatto il 8/11: colonna `schools.attendance_warning_share` (0,80) nel gruppo `RISK`, letta da `yearValidity`; blocco «Assenze e rischio di abbandono» in `/segreteria/parametri`; test di dominio, db ed e2e (`conf-2.e2e.test.ts`). Migrazioni `0145_attendance_warning_share` e `0146_attendance_warning_share_grants`.
