# DEL-1 — Votazione segreta

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `packages/domain/src/deliberations.ts`, `apps/api/src/deliberations/deliberations.service.ts`
- Esempio: la specifica `apps/api/src/deliberations/del-1.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/deliberations`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/deliberations/del-1.e2e.test.ts` (commento `// TASK DEL-1`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Test di permesso negato che devono restare verdi: `apps/api/src/deliberations/deliberations.e2e.test.ts` (`body_role_required`, `not_a_member`).
Regola di legge incerta: quando il voto è segreto (D.Lgs. 297/1994 e regolamenti degli organi) è «Da verificare»: una voce in `docs/decisions.md`.
