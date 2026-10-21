# REG-1 — Ora effettiva e autorizzazione obbligatorie per ritardi e uscite

- Priorità: P1
- Area: Registro di classe
- Livello: media
- Chi: —
- File: `apps/api/src/register/register.service.ts`, `packages/contracts/src/register.ts`
- Esempio: la specifica `apps/api/src/register/reg-1.e2e.test.ts` (test saltati, `// TASK REG-1`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/register`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/register/reg-1.e2e.test.ts` e fallo passare: impostazione della scuola `requireClockTimes` (`GET`/`POST /school/register-settings`, colonna nuova in `schools`, falsa di default così i client che non mandano ora e autorizzazione non si rompono); se vera, `clock_time_required` e `authorisation_required` (400). Voce in `docs/decisions.md`

Test di permesso negato che devono restare verdi: `apps/api/src/register/attendance-times.e2e.test.ts` (`role_required` sulle campanelle) e `apps/api/src/school-settings/school-settings.e2e.test.ts` (`role_required`); il nuovo `POST /school/register-settings` è solo della presidenza.
