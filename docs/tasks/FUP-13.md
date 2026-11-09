# FUP-13 — E2e web delle famiglie: libretto, permessi, colloqui e pagella

- Priorità: P2
- Area: Flussi ibridi (HYB-4, HYB-5, HYB-10)
- Livello: facile
- Chi: —
- File: `apps/web/e2e/family.e2e.ts`, `apps/web/e2e/office.e2e.ts`, `apps/web/src/components/justifications.tsx`, `apps/web/src/app/(app)/famiglia/[sid]/permessi`, `apps/web/src/app/(app)/famiglia/[sid]/pagelle`
- Esempio: `il genitore delega il ritiro` in `apps/web/e2e/admin.e2e.ts`
- Controllo: le nuove prove Playwright verdi in dev (giorno feriale), poi `pnpm check`
- Fatto quando: Prove Playwright con `expectAccessible` per: giustificazione dal libretto con la scansione (HYB-4); permesso permanente e uscita anticipata chiesti dalla famiglia e decisi dalla segreteria (HYB-5); prenotazione per conto del genitore, elenco del giorno e presa visione della pagella con consegna firmata (HYB-10).

Aperto da HYB-4, HYB-5, HYB-10 (9/11).
