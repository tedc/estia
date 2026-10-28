# SUB-3 — Cruscotto delle supplenze: ore già coperte, ore contese, nessuno disponibile

- Priorità: P1
- Area: Personale › Supplenze dell'ultimo minuto
- Livello: media
- Chi: —
- File: `dashboard` in `apps/api/src/cover/cover.service.ts`, `CoverDashboardSchema` in `packages/contracts/src/staff.ts`, `apps/web/src/app/(app)/segreteria/supplenze/page.tsx`
- Esempio: il cruscotto attuale e i test `apps/api/src/cover/cover.e2e.test.ts`
- Controllo: i test di `cover`, poi `pnpm check`
- Fatto quando: (1) le ore già coperte restano nel cruscotto con il nome del supplente e si annullano
  con un motivo (oggi spariscono); (2) per ogni ora un segnale «contesa» quando i buchi sono più dei
  candidati distinti, così si parte dai casi difficili; (3) un'ora senza nessun candidato è in cima e
  ben visibile, non solo un pulsante disattivato. Campi nuovi nel contratto, senza togliere i vecchi
