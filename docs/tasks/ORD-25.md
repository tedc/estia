# ORD-25 — Calendario e giorni di lezione per ordine o plesso

- Priorità: P1
- Area: Struttura › Calendario
- Livello: difficile
- Chi: —
- File: inizio e fine delle lezioni in `packages/db/src/schema/structure.ts` (`school_years`), i giorni di
  lezione in `packages/db/src/schema/schools.ts`, il calendario in `packages/domain/src/calendar.ts`, i
  periodi, la pagina `apps/web/src/app/(app)/segreteria/calendario/page.tsx`
- Esempio: le campanelle per plesso (`slot_times`) in `packages/db/src/schema/timetable.ts`
- Controllo: test di dominio, test RLS se nasce una tabella, e2e dell'API, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. In un comprensivo l'infanzia finisce le lezioni più
tardi di primaria e media; la primaria a tempo pieno va dal lunedì al venerdì, la media a volte anche il
sabato; il CPIA ha periodi suoi. Dopo ORD-2.

Fatto quando:

1. **Fine delle lezioni e giorni di lezione** si possono dare per ordine o per plesso; senza valore vale
   quello della scuola.
2. **I periodi** (trimestri, quadrimestri) si possono dare per ordine.
3. Il calendario, «Oggi», le assenze e il conto delle ore usano le date dell'ordine della classe.
4. La schermata del calendario mostra le differenze per ordine in una vista sola.
