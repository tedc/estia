# Integration notes: group «authz» (SEC-7, SEC-8, SEC-9, SEC-14)

Branch `worktree-wf_3237a632-b7c-3`, from `8ab9a68`. Two commits:

1. `fix(api): the secretariat reads the register …` (SEC-7, SEC-14, the migrations)
2. `fix(api): no identity oracle across schools …` (SEC-8, SEC-9)

## Migrations (renumber on integration)

- `packages/db/drizzle/0289_sec_authz.sql` (generated): `memberships.display_name`, `invited_at`,
  `accepted_at`, `declined_at` and their check; `schools.staff_self_recording`,
  `schools.register_override_roles` and its check.
- `packages/db/drizzle/0290_sec_authz_invitations.sql` (custom): `registro_memberships_of` counts
  only roles in force, new `registro_invitations_of`, `GRANT UPDATE` on the two new `schools` columns.

Other groups also generated `0289`/`0290` (I saw a SEC-12 commit message with the same numbers).
Renumber these two, fix `packages/db/drizzle/meta/_journal.json` and the snapshots: the SQL does not depend on the
number. `0290` must run after `0289` (the functions read the new columns).

## Shared files touched

- `packages/domain/src/permissions.ts`, `packages/contracts/src/me.ts`: capability
  `register.override` added at the end of `CAPABILITIES` (presidenza only). If another group adds a
  capability, keep both, in the same order in domain and contracts, and fix the capability lists in
  `apps/api/src/me/staff-roles.e2e.test.ts`.
- `packages/contracts/src/school-settings.ts`: `REGISTER_OVERRIDE_ROLES`, `annulOthersRoles` in
  `RegisterSettingsSchema` (optional); `packages/contracts/src/staff-attendance.ts`: `selfRecording`
  (optional); `packages/contracts/src/people.ts`: `InvitationSchema`.
- `apps/api/src/common/access.ts`: new `mayOverrideRegister`, `mayAnnulOthersActs`,
  `requireClassRegisterWrite`, `requireCouncilPaperRecorder`, `classesKeptOn`, `registerDaysIn`,
  `inSpans`; `requireCouncilChair` no longer lets `register.admin` through; `teachingsOn` also
  returns `studyGroupId`; the `council_chair_required` message changed (the code did not).
- `apps/api/src/school-settings/criteria.ts`: `REGISTER` and `STAFF_ATTENDANCE` groups, new
  `requireNotOwnRecord`.
- `apps/api/src/app.module.ts`: `InvitationsController`, `InvitationsService`.
- `apps/api/src/school-context/school-context.guard.ts`: a pending invitation is not a role.
- `packages/client/src/paths.ts`: regenerated; regenerate again after merging
  (`pnpm --filter @registro/client generate`).
- `docs/auth.md`, `docs/api.md`, `docs/decisions.md` (two entries dated 20/11), the four cards.
- Web: `apps/web/src/components/session.tsx` (directory loads `/staff-members` for non-office),
  `apps/web/src/app/page.tsx` (invitations on the school picker), the two settings blocks. No edit
  to `apps/web/src/components/fields.tsx` or `ui.tsx` (only imports of `Checkbox`, `Block`, …).

## Behaviour changes other groups may hit

- The secretariat (`secretary`, `dsga`, `admin_assistant_students`) now gets 403 on `POST /grades`,
  `/notes`, `/assessments`, `/lessons` (outside its posts), scrutiny grades, opening/closing
  scrutinies, outcomes, competence certificates, plan approvals by the council and derogations.
  A test that used `s.secretary` for those must use the principal or the class coordinator (I fixed
  `competences.e2e.test.ts` and `plan-4.e2e.test.ts`).
- `GET /students`, `GET /members` and `GET /classes/:id/enrollments` are scoped for teachers.
- `POST /members` for an email that already exists creates a pending invitation when the person has
  no role in force in the school: a test that adds an existing account to a second school and then
  acts as that person must accept first (`POST /me/invitations/:id/accept`). The fixtures always use
  new emails, so nothing changed there.

## Local environment

- Test database `registro_test_sec_authz` on port 5433 (owner `registro`, `CONNECT` to
  `registro_app` and `registro_auth`), only in this worktree's `.env` (not committed).
- `apps/web/e2e/.demo-school.json` was missing in the worktree and `pnpm docs:check` fails on
  it (cited by the accessibility audit of `8ab9a68`): I wrote a local, ignored `{}` so the check
  runs. Not committed.

## Still open (in the cards)

- SEC-7: `recordRecovery` still lets the secretariat record recovery tests; other `isAdmin`
  annulments outside the register (trips, forms, bookings, textbooks) untouched.
- SEC-8: other lists still show `users.display_name`; the RLS on `users` lets a school with a
  pending invitation read the account's email and name; hiring by tax code; re-inviting after a
  decline hits `memberships_role_unique`.
- SEC-9: `listGrades` has the same undated enrollment join; other per-class reads to review day by day.
- SEC-14: own staff absences; `recovered` hour-bank rows written with a substitution.

## Adversarial review (20/11, second agent)

Fixed in a separate commit on this branch:

- SEC-14: `POST staff-attendance/clock-ins/batch` takes a `userId`, so the office recorded its own
  clock-ins through it (and through a crafted reader file): the importer's own rows are now line
  errors unless `selfRecording`. The DSGA, a writer of the staff-attendance rules, could switch
  `selfRecording` on for themselves: the field is now restricted to the presidenza
  (`CriteriaGroup.restricted`, a new optional key checked in `SchoolSettingsService.updateCriteria`).
- SEC-8: the password was hashed only for a new account, so the answer time of `POST /members` with
  a password told whether the email existed: it is hashed first. `notify()` no longer queues mail
  or push for a person whose only roles in the school are pending invitations (they stay among the
  recipients and in `recipientCount`, which would otherwise be an oracle); the teachers' import does
  not send the set-password link to an invited account; the client token guard counts only roles in
  force.
- **Residual, high:** the identity oracle of SEC-8 is still reachable through any list that reads
  `users.displayName` (about forty services): add the email with a probe name, read it in another
  list. Written at the top of the open items of `docs/tasks/SEC-8.md`.
