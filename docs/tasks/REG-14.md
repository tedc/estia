# REG-14 — Lista di evacuazione per plesso o per scuola

- Priorità: P1
- Area: Registro di classe
- Livello: media
- Chi: —
- File: `apps/api/src/safety/safety.service.ts`, `apps/api/src/safety/safety.controller.ts`
- Esempio: la specifica `apps/api/src/safety/reg-14.e2e.test.ts` (test saltati, `// TASK REG-14`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/safety`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/safety/reg-14.e2e.test.ts` e fallo passare: `GET /campuses/:id/evacuation-list` e `GET /evacuation-list` (presidenza e personale della sicurezza; `role_required` 403 per un docente) con un blocco per classe costruito come la lista della classe, chi è fuori classe sotto `away`, mai le note sanitarie

Test di permesso negato che devono restare verdi: `apps/api/src/safety/safety.e2e.test.ts` (`not_your_class`, `role_required`: note sanitarie e lista della classe).
