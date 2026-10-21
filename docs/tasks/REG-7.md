# REG-7 — Supplente che svolge la propria materia

- Priorità: P1
- Area: Registro di classe
- Livello: media
- Chi: —
- File: `apps/api/src/substitutions/substitutions.service.ts`, `packages/domain/src/lessons.ts`
- Esempio: la specifica `apps/api/src/substitutions/reg-7.e2e.test.ts` (test saltati, `// TASK REG-7`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/substitutions`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/substitutions/reg-7.e2e.test.ts` e fallo passare: `POST /substitutions` accetta `subjectId`, una materia che il supplente insegna nella scuola (`subject_not_taught_by_substitute` 400); il supplente firma con quella materia e la lezione conta per essa, non per quella del titolare (colonna nuova in `substitutions`, solo in aggiunta)

Test di permesso negato che devono restare verdi: `apps/api/src/substitutions/substitutions.e2e.test.ts` (`role_required`, `not_your_class`, `substitution_subject_mismatch`).
