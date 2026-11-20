# Integration notes — group «mad» (SEC-12, SEC-20, with FUP-45)

Branch `worktree-wf_3237a632-b7c-5`. Test database used: `registro_test_sec_mad` on 5433 (only in
this worktree's `.env`, not committed).

## Migrations (renumber on merge)

- `packages/db/drizzle/0289_sec_12_mad_limits.sql` (generated): `notification_kind` +
  `mad_limit`; `mad_mails_kind_check` + `tax_code_reused`; `push_subscriptions_revoked_check` +
  `access_ended`; `schools.mad_daily_submissions`, `mad_daily_upload_kb`,
  `mad_daily_protocol_entries`, `mad_curriculum_max_kb` with `schools_mad_limits_check`.
- `packages/db/drizzle/0290_sec_12_mad_limits_grants.sql` (custom): `GRANT UPDATE` of the four
  columns to `registro_app`; `registro_schools_with_mad()` (SECURITY DEFINER, fixed `search_path`).

Snapshots `packages/db/drizzle/meta/0289_snapshot.json`, `packages/db/drizzle/meta/0290_snapshot.json`
and two journal entries. If another group also adds a `notification_kind` value, a check on
`push_subscriptions` or columns to `schools`, regenerate in order: the snapshots chain.

Pre-existing on this base: `docs/compliance/audit-accessibilita-2026-11-20.md` cites the generated,
gitignored `apps/web/e2e/.demo-school.json`, so the docs check fails on a fresh worktree. Here a
local placeholder `{}` (gitignored, not committed) let `pnpm check` pass.

## Shared files touched (small edits)

- `packages/domain/src/vocabulary.ts`, `packages/contracts/src/notifications.ts`,
  `packages/domain/src/notifications.ts` (headline), `apps/web/src/lib/format.ts` (label): new
  notification kind `mad_limit`. `packages/domain/src/notifications.test.ts`: matrix length 28 → 30
  (two more rows per new kind: if another group adds a kind, add 2 per kind).
- `packages/db/src/schema/schools.ts`, `mad.ts`, `notifications.ts`.
- `apps/api/src/school-settings/criteria.ts` (`MAD` group: `limits`; `madLimitsOf`),
  `school-settings.controller.ts` (view with `limits` and `defaults.limits`).
- `apps/api/src/worker.ts`: `createStorage(config)` for the worker; `eraseDueMad(db, storage)`;
  `sweepOrphanMadCurricula` once a day.
- `apps/web/src/components/shell.tsx`: only `signOut` (+ one import). `fields.tsx` and `ui.tsx`
  were not touched.
- `packages/client/src/paths.ts`: regenerated.

## API changes (all additive)

- `FileStorage` has `delete(key)` and `list(schoolPrefix)` (local and S3). Any test double of
  `FileStorage` elsewhere must add them. S3 key needs `DeleteObject` and `ListBucket`
  (`docs/deploy.md`).
- `eraseDueMad(db, storage, options)`: the signature gained `storage` (second argument); it
  returns `{ erased, failed }`.
- `GET/POST /school/mad-settings`: `limits` (optional in writing, kept when left out; always in
  the answer and in `defaults`); error `limit_out_of_range`.
- Public form: 429 `mad_daily_limit` from submit, upload and confirm; `maxCurriculumBytes` now is
  the school's `curriculumMaxKb` within `ATTACHMENT_MAX_BYTES`.
- `GET /mad/applications`: `duplicateTaxCode` per offer. `GET /mad/applications/:id/curriculum`:
  422 `mad_curriculum_quarantined` before the e-mail is confirmed.
- Confirmation supersedes only offers of the same e-mail; others with the same codice fiscale get
  a `tax_code_reused` mail. `mad.confirm` details gain `sameTaxCodeOtherEmail`.
- New audit actions: `mad.daily_limit`, `mad.curriculum_orphans_delete`; `mad.erase` details gain
  `curriculum`.
- Push: `revoked_reason = 'access_ended'` when the person has no membership in force (worker).

## Tests

- `apps/api/src/staff-hiring/mad-sec-12.e2e.test.ts` (new, 8 tests; 4 fail on the old service).
- `apps/api/src/push/push.e2e.test.ts` (+1, fails before the fix).
- `apps/api/src/storage/storage.test.ts` (+2), `packages/domain/src/mad.test.ts` (+3),
  `apps/web/src/lib/push-device.test.ts` (new, 3).

## Adversarial review (20/11, second agent)

- SEC-20: `forgetPushOnThisDevice` now calls `unsubscribe()` even when the register call fails or
  times out (before, an offline lab PC stayed subscribed); each step has its own timeout and the
  timer is cleared. `push-device.test.ts` now 4 tests.
- SEC-12: at most one `tax_code_reused` mail per earlier offer per Italian day (many addresses
  reusing one codice fiscale could flood the earlier address, up to the protocol cap).
- SEC-12: `sweepOrphanMadCurricula` audits only the keys it deleted and keeps going when a delete
  fails (before, a failure midway rolled back the audit of files already gone).
- Two new e2e tests in `mad-sec-12.e2e.test.ts` (10 total). The integrator fixed the second one: the sweep visits only schools with an offer, so the test submits one first.

## Not done (in the cards)

- SEC-12: confirmation refused at the protocol cap may lapse past `confirmHours` (school choice).
- SEC-20: Playwright e2e of sign-out (simulated `pushManager`).
- Not edited, as asked: `docs/gaps.md`, `docs/devlog.md`, `memory/current-task.md`. FUP-45 can be
  closed in `docs/gaps.md`.
