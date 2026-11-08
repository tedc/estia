# DEL-1 — Votazione segreta

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: —
- File: `packages/domain/src/deliberations.ts`, `apps/api/src/deliberations/deliberations.service.ts`
- Esempio: la specifica `apps/api/src/deliberations/del-1.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/deliberations`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/deliberations/del-1.e2e.test.ts` (commento `// TASK DEL-1`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Test di permesso negato che devono restare verdi: `apps/api/src/deliberations/deliberations.e2e.test.ts` (`body_role_required`, `not_a_member`).
Regola di legge incerta: quando il voto è segreto (D.Lgs. 297/1994 e regolamenti degli organi) è «Da verificare»: una voce in `docs/decisions.md`.

**Serve una migrazione (2026-10-21).** Una votazione segreta va registrata come tale: oggi `deliberations` non ha una colonna per il tipo di votazione, e nel segreto il voto del presidente non prevale in parità, quindi cambia anche il controllo `deliberations_outcome_check`. Per questo il livello è salito a `difficile`.

Fatto il 8/11: `voting` `open`|`secret` sulla delibera con `blankBallots` e `invalidBallots`; nel segreto niente voto del presidente (`chair_vote_not_allowed`) e la parità respinge; il verbale dice «a scrutinio segreto»; le schede bianche contano tra i voti espressi solo se la scuola lo sceglie (`blankBallotsRule` in `deliberation-settings`, blocco «Organi collegiali» in Parametri). Specifica `del-1.e2e.test.ts` senza skip, con un terzo caso sulle schede bianche. Migrazione da generare (INTEGRATION-NOTES.md).
