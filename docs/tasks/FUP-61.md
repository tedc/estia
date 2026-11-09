# FUP-61 — Registro su carta: argomento del foglio, controllo dell'orario, ruolo, evacuazioni

- Priorità: P2
- Area: Flussi ibridi (HYB-11)
- Livello: media
- Chi: —
- File: `apps/api/src/paper-register/paper-register.service.ts`, `apps/api/src/paper-register/paper-hours.ts`, `apps/api/src/today/today.service.ts`, `apps/api/src/school-settings/criteria.ts` (`PAPER_REGISTER`)
- Esempio: `paper-register-settings` e `apps/web/src/components/print-sheet.tsx`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: L'argomento scritto sul foglio si può trascrivere nel registro insieme alla firma. «Firmata sul foglio» controlla l'orario del docente e il suo ruolo di docente, non basta un ruolo di segreteria. Una voce sceglie se con la sola carta `/oggi` mostra le ore da firmare (all'inizio no). Una voce imposta il numero minimo di prove di evacuazione (all'inizio nessuno) e il riepilogo in `/statistiche` lo segnala.

Aperto da HYB-11 (9/11).
