# SEC-1 — Dati particolari solo con una capacità dedicata

- Priorità: P1
- Area: Sicurezza
- Livello: difficile
- Chi: —
- File: `packages/domain/src/permissions.ts`, `packages/domain/src/student-plans.ts` (`planAccess`),
  `apps/api/src/common/access.ts` (`relationToStudent`), `apps/api/src/safety/`,
  `apps/api/src/discipline/`, `apps/api/src/bodies/bodies.service.ts` (letture del GLO)
- Esempio: la capacità `plans.deadlines` in `packages/domain/src/permissions.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/student-plans src/safety src/discipline src/bodies`, poi `pnpm check`
- Fatto quando: il test `apps/api/src/student-plans/special-data.e2e.test.ts` › «keeps plans and
  health notes from the DSGA» passa: **togli lo skip e fallo passare**

Oggi chi ha `register.admin` passa per `isAdmin()` e legge e scrive PEI, PDP, PFI, note sanitarie,
provvedimenti, religione e riunioni del GLO. Dal 21/10 `register.admin` comprende anche il DSGA e
l'ufficio alunni (`admin_assistant_students`). Il DSGA gestisce la contabilità: non deve leggerli.

Cosa fare: una capacità nuova (per esempio `special.read`, aggiunta in fondo a `CAPABILITIES`) a
dirigente, vicepreside, collaboratori del DS, segreteria storica e referente per l'inclusione (per i
piani); `planAccess('admin')`, le note sanitarie, i provvedimenti e le letture del GLO la chiedono al
posto di `isAdmin()`. Anche `POST /student-plan-approvals/:id/cancel` la chiede.

**Da verificare** (voce in `docs/decisions.md`): se l'ufficio alunni, che tiene il fascicolo dello
studente, debba leggere i piani. Il test non lo decide.

Test di permesso negato che devono restare verdi:
- `apps/api/src/student-plans/student-plans.e2e.test.ts` e `plan-cycle.e2e.test.ts` (docente non
  della classe, genitore, GLO nascosto agli altri docenti, tutore escluso dal GLO);
- `apps/api/src/safety/safety.e2e.test.ts` (`health_access_denied`, `not_your_student`);
- `apps/api/src/discipline/discipline.e2e.test.ts`;
- `apps/api/src/me/staff-roles.e2e.test.ts` (capacità per ruolo).
