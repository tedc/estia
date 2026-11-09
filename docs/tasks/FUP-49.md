# FUP-49 — Domande del personale su carta: annullare, stampare, protocollo, limite di data

- Priorità: P2
- Area: Personale (HYB-9)
- Livello: difficile
- Chi: —
- File: `apps/api/src/staff-requests/staff-requests.service.ts`, `packages/db/src/schema/staff-requests.ts`, `apps/web/src/app/(app)/personale/page.tsx`, `apps/api/src/school-settings/criteria.ts` (`STAFF_LEAVE`)
- Esempio: `apps/web/src/components/print-sheet.tsx` e `apps/api/src/register/cancellation.ts`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Una malattia o uno sciopero registrati da carta per errore si annullano con motivo e autore (cambio additivo al vincolo). Una domanda già presentata si stampa con il suo numero di protocollo. Due voci di `STAFF_LEAVE`: la decisione su carta ha il suo protocollo in uscita o quello scritto a mano (all'inizio il primo, come oggi); fin quanti giorni indietro può andare la data di consegna (all'inizio senza limite).

Aperto da HYB-9 (9/11).
