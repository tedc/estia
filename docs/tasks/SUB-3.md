# SUB-3 — Cruscotto delle supplenze: ore già coperte, ore contese, nessuno disponibile

- Priorità: P1
- Area: Personale › Supplenze dell'ultimo minuto
- Livello: media
- Chi: —
- File: `dashboard` in `apps/api/src/cover/cover.service.ts`, `CoverDashboardSchema` in `packages/contracts/src/staff.ts`, `apps/web/src/app/(app)/segreteria/supplenze/page.tsx`
- Esempio: il cruscotto attuale e i test `apps/api/src/cover/cover.e2e.test.ts`
- Controllo: i test di `cover`, poi `pnpm check`
- Fatto quando: (1) si assegna con un clic sul nome e una conferma; l'ora resta nel cruscotto come
  «✓ Supplenza a …» con «Togli» (annullamento con motivo), invece di sparire; (2) chi ha già una
  supplenza in quell'ora sparisce dagli elenchi delle altre ore scoperte della stessa ora (già vero
  lato API); (3) per ogni ora un segnale «contesa» quando le ore ancora da coprire sono più dei
  candidati distinti; (4) un'ora senza nessun candidato è in cima e ben visibile. Campi nuovi nel
  contratto, senza togliere i vecchi

Come `teachers-table` del 29/10 (`oreDaCoprire` con `assegnate` e `occupati`).
