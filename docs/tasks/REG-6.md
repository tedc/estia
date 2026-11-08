# REG-6 — Verifiche: tipi che contano e verifiche per gruppo

- Priorità: P1
- Area: Registro di classe
- Livello: difficile
- Chi: Claude (8/11)
- File: `apps/api/src/agenda/agenda.service.ts`, `packages/domain/src/assessments.ts`
- Esempio: la specifica `apps/api/src/agenda/reg-6.e2e.test.ts` (test saltati, `// TASK REG-6`)
- Controllo: `pnpm --filter @registro/domain exec vitest run src/assessments.test.ts`,
  `pnpm --filter @registro/api exec vitest run src/agenda`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/agenda/reg-6.e2e.test.ts` e fallo passare: `POST /school/assessment-settings` (presidenza) con `countedKinds`; `POST /assessments` accetta `studyGroupId` e una verifica di gruppo conta solo per i suoi studenti nel limite giornaliero (regola in `packages/domain/src/assessments.ts`)

Test di permesso negato che devono restare verdi: `apps/api/src/agenda/agenda.e2e.test.ts` (`not_your_class`) e `apps/api/src/school-settings/school-settings.e2e.test.ts` (`role_required`).

**Serve una migrazione (2026-10-21).** «I tipi che contano» è una scelta della scuola che oggi non ha colonna (serve per esempio `schools.counted_assessment_kinds` con il suo `GRANT UPDATE`), e `assessments` non ha `study_group_id` per legare una verifica a un gruppo. Per questo il livello è salito a `difficile`.

Fatto il 8/11: `POST /school/assessment-settings` (`countedKinds`, schermata in «Parametri»), `POST /assessments` con `studyGroupId`, conteggio per studente in `checkAssessmentLoad`; specifica senza skip. Migrazioni `0163_assessment_kinds_groups` e `0164_assessment_kinds_groups_rls` (grant).
