# ALBO-5 — Scadenza dei dati di Amministrazione trasparente

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/albo/transparency.service.ts`, `packages/domain/src/albo.ts`
- Esempio: lo stato in pubblicazione / archivio in `packages/domain/src/albo.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/albo`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/albo/albo-5.e2e.test.ts` (`// TASK ALBO-5`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/albo/albo.e2e.test.ts` (`albo_publish_required`) e `apps/api/src/albo/public-access.e2e.test.ts`

Il conteggio dei cinque anni (D.Lgs. 33/2013, art. 8, c. 3: dal 1° gennaio dell'anno dopo) diventa un parametro del dominio con una voce «Da verificare» in `docs/decisions.md`: alcuni dati hanno termini propri.
