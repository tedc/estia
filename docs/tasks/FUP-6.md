# FUP-6 — Uscite: deroga per singola uscita e accompagnatori in più nel totale richiesto

- Priorità: P1
- Area: Uscite (CONF-6)
- Livello: difficile
- Chi: —
- File: `packages/domain/src/trips.ts` (`requiredCompanions`, `checkTripApproval`), `apps/api/src/trips/trips.service.ts`, `packages/db/src/schema/trips.ts`, `packages/contracts/src/trips.ts`, `apps/web/src/app/(app)/uscite/page.tsx`
- Esempio: `extraCompanionsForDisability` in `packages/domain/src/trips.ts`; annullamento con motivo come in `apps/api/src/register/cancellation.ts`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: `requiredCompanions` nella risposta dell'uscita somma gli accompagnatori in più per gli studenti con PEI, così la pagina dice subito quanti ne mancano invece di farlo scoprire al rifiuto dell'approvazione. La presidenza può dare per una singola uscita una deroga al rapporto, con motivo, autore e data: due colonne nuove su `field_trips` (migrazione solo additiva, poi `GRANT`), annullabile con motivo, registrata in `audit_log`, letta da `checkTripApproval`. La deroga è un atto, non si sovrascrive.

Aperto da CONF-6 (8/11): `FieldTrip.requiredCompanions` non conta gli accompagnatori in più e la deroga per uscita non esiste.
