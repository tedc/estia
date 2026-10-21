# REC-2 — Comunicazione formale di non avvalimento dei corsi di recupero

- Priorità: P1
- Area: Scrutini e recupero
- Livello: media
- Chi: —
- File: `apps/api/src/support/support.service.ts`
- Esempio: la specifica `apps/api/src/support/rec-2.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/support`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/support/rec-2.e2e.test.ts` (commento `// TASK REC-2`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Test di permesso negato che devono restare verdi: `apps/api/src/support/support.e2e.test.ts` (`role_required`, `not_your_course`), `apps/api/src/families/families.e2e.test.ts` (escluso e maggiorenne).
Regola di legge incerta: la forma della dichiarazione (O.M. 92/2007, art. 7) è «Da verificare»: una voce in `docs/decisions.md`.
