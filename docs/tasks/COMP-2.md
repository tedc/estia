# COMP-2 — Nomine: il DS le prepara, il docente le accetta dal registro

- Priorità: P1
- Area: Segreteria digitale › Compensi accessori
- Livello: difficile
- Chi: —
- File: il modulo `compensation` (dopo COMP-1 e ORG-1); sportello `apps/web/src/app/(app)/personale/page.tsx`
- Esempio: le circolari con firma e presa visione (`apps/api/src/communications/`) e il protocollo
- Controllo: i test del modulo, poi `pnpm check`
- Fatto quando: il DS prepara le nomine da un modello per figura o gruppo (compiti, periodo, ore o
  forfait, compenso previsto, voce del budget), anche in blocco (tutti i coordinatori di classe); la
  nomina è protocollata, firmata dal DS e notificata; il docente la legge e la accetta (o la rifiuta
  con motivo) dal registro entro la scadenza; l'accettazione impegna il budget (COMP-1) e compare
  nell'organigramma (ORG-1); niente da ricaricare a mano in un altro gestionale

Il budget c'è (COMP-1, `apps/api/src/compensation/`): la nomina sceglie una voce
(`compensation_lines`) e, accettata, aggiunge `committedCents` alla risposta di `GET compensation`
(campo nuovo, non si cambiano quelli che ci sono).
