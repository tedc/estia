# FUP-9 — Prova riservata: segreteria, un collega, rilascio ritirato

- Priorità: P2
- Area: Verifiche (PRV-1)
- Livello: difficile
- Chi: —
- File: `apps/api/src/agenda/agenda.service.ts`, `packages/domain/src/assessment-papers.ts`, `packages/db/src/schema/agenda.ts`, `apps/api/src/school-settings/criteria.ts` (`ASSESSMENT_PAPERS`)
- Esempio: `checkPaperRelease` in `packages/domain/src/assessment-papers.ts`; `apps/api/src/register/cancellation.ts` per ritirare con motivo
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Tre scelte aperte su una prova allegata: (1) una voce del gruppo `ASSESSMENT_PAPERS` dice se la segreteria può leggerla (all'inizio no); (2) il docente può darla a un singolo collega scelto, con riga propria e `audit_log`; (3) il rilascio si ritira con motivo, autore e data (mai cancellato: il trigger attuale resta sul rilascio, il ritiro è una riga o colonne nuove). Ogni lettura da fuori dal docente è registrata.

Aperti da PRV-1 (8/11): la segreteria non vede la prova, non si dà a un collega, il rilascio non si ritira.
