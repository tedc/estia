# FUP-35 — Delibere: voto segreto per tipo di organo e numero legale della seduta

- Priorità: P2
- Area: Delibere (DEL-1, DEL-2)
- Livello: media
- Chi: —
- File: `packages/domain/src/deliberations.ts`, `apps/api/src/deliberations/deliberations.service.ts`, `apps/api/src/school-settings/criteria.ts` (`DELIBERATIONS`), `apps/web/src/app/(app)/organi/sedute/[id]/page.tsx`, `packages/db/src/schema/deliberations.ts`
- Esempio: `blankBallotsRule` in `DELIBERATIONS`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Una voce `secretVotingFor` sceglie per quali tipi di organo il voto può essere segreto (all'inizio tutti). Una voce sceglie se il numero legale si conta alla presenza del punto o all'appello d'apertura, per le scuole il cui regolamento lo dice. Chi esce e rientra più volte è rappresentato (tabella dei movimenti nuova, additiva). L'atto all'albo dice quando la delibera è decisa dal voto del presidente in parità. Il vincolo del database sul voto segreto accetta solo rifiuti coerenti con i totali.

Aperto da DEL-1 e DEL-2 (8/11).
