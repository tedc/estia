# REG-10 — Provvedimenti: comunicazione alla famiglia ed effetto sulla frequenza

- Priorità: P1
- Area: Registro di classe
- Livello: media
- Chi: —
- File: `apps/api/src/discipline/discipline.service.ts`, `apps/api/src/common/notify.ts`
- Esempio: la specifica `apps/api/src/discipline/reg-10.e2e.test.ts` (test saltati, `// TASK REG-10`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/discipline`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/discipline/reg-10.e2e.test.ts` e fallo passare: un provvedimento crea la notifica `disciplinary_measure` alla famiglia (mai la descrizione); nei giorni di allontanamento l'appello mostra `suspended` e un'assenza è rifiutata (`student_suspended` 422). Se quei giorni contano per la validità dell'anno è un parametro della scuola con una voce «Da verificare» in `docs/decisions.md`

Test di permesso negato che devono restare verdi: `apps/api/src/discipline/discipline.e2e.test.ts` (`recorder_required`, `role_required`).
