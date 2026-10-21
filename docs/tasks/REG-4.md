# REG-4 — Sciopero e assemblea tolgono le ore da firmare

- Priorità: P1
- Area: Registro di classe
- Livello: facile
- Chi: —
- File: `apps/api/src/today/today.service.ts`, `apps/api/src/class-events/class-events.service.ts`
- Esempio: la specifica `apps/api/src/class-events/reg-4.e2e.test.ts` (test saltati, `// TASK REG-4`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/today src/class-events`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/class-events/reg-4.e2e.test.ts` e fallo passare: `today.service.ts` toglie dalle ore da firmare quelle coperte da un'annotazione `class_assembly` o `strike` non annullata della classe (come fa con `tripHoursOfClasses`); annullata l'annotazione, le ore tornano

Test di permesso negato che devono restare verdi: `apps/api/src/class-events/class-events.e2e.test.ts` (`not_your_class`).
