# Integration notes: CONF-2 (soglia di allerta per le assenze)

Branch card/conf-2. No migration was generated here (no database touched): the integrator
generates it from the Drizzle schema (`packages/db/src/schema/schools.ts`) and checks it against
the SQL below, then runs the DB tests.

## SQL needed (two migrations, as 0141/0142)

```sql
-- 01xx_attendance_warning_share.sql (from drizzle-kit generate; review it matches)
ALTER TABLE "schools" ADD COLUMN "attendance_warning_share" numeric(3, 2) DEFAULT '0.80' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_attendance_warning_share_check" CHECK ("schools"."attendance_warning_share" > 0 and "schools"."attendance_warning_share" <= 1);
```

```sql
-- 01xx_attendance_warning_share_grants.sql (hand written)
-- The share of the allowed absences from which a student is «at risk» of losing the year
-- (CONF-2): changed by the presidenza with the other risk thresholds (school.risk_settings in
-- audit_log). No new table: schools already has RLS; only the column grant is new.
GRANT UPDATE (attendance_warning_share) ON schools TO registro_app;
```

No new table, so no `registro_enable_tenant_rls` call and no `GRANT SELECT, INSERT`
(`schools` is already readable by `registro_app` under its RLS policy).

## Tests to run with a database

- `packages/db/src/attendance-warning-share.test.ts` (default, check constraint, update grant, isolation).
- `apps/api/src/school-settings/conf-2.e2e.test.ts` (default 0.8, presidenza only, validation,
  effect on overview for teacher and family and on class statistics, older client without the
  field keeps the share, audit_log).
- `apps/api/src/school-settings/criteria.e2e.test.ts` (risk-settings now answers `attendanceWarningShare`).
- Web: `apps/web/e2e/admin.e2e.ts` › «parametri: la presidenza sceglie da quando uno studente è vicino al limite di assenze».

## docs/decisions.md entry

```md
## 2026-11-08: la soglia «vicino al limite di assenze» la sceglie la scuola (CONF-2)

**Contesto.** Il registro segnalava uno studente «vicino al limite» quando aveva fatto l'80%
delle assenze consentite (`DEFAULT_ATTENDANCE_OPTIONS.warningShare`), fisso nel codice: il
segnale arriva al docente, alla famiglia e nelle statistiche, e una scuola può volerlo prima o dopo.

**Decisione.** Colonna `schools.attendance_warning_share` (numeric, maggiore di 0 e al più 1,
predefinito 0,80) nel gruppo `RISK` (`GET/POST school/risk-settings`, campo
`attendanceWarningShare`), letta da `yearValidity` e passata ad `attendanceValidity`. La cambia la
presidenza da «Parametri della scuola»; ogni modifica è in `audit_log` (`school.risk_settings`).
I 3/4 di frequenza restano una costante: sono di legge (DPR 122/2009, art. 14, c. 7).

**Compatibilità.** Nel corpo del `POST` il campo è facoltativo: un client che non lo manda lascia
la soglia della scuola com'è. Nella risposta c'è sempre.
```

## docs/devlog.md line

```md
- 8/11 — CONF-2: la soglia «vicino al limite di assenze» è della scuola (`schools.attendance_warning_share`, 0,80) nel gruppo `RISK`, letta da `yearValidity`; blocco in `/segreteria/parametri` con anche le soglie di rischio (prima senza schermata); test di dominio (+2), db (3) ed e2e API (5) e web (1). Migrazione da generare (`INTEGRATION-NOTES.md`).
```

## Left open

- `docs/gaps.md`: mark CONF-2 done.
- The thresholds of the dropout risk (`RISK`) had no screen before; the new block shows them too.
- `attendanceWarningShare` is optional in `RiskSettingsSchema` (input compatibility); if the
  integrator prefers a required field in the answer, split input and output schemas.
