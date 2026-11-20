# Integration notes: group «session» (SEC-3, SEC-5, SEC-6, SEC-13, SEC-17)

Branch `worktree-wf_3237a632-b7c-2`, from `8ab9a68`. Security audit of 20/11
(`docs/compliance/audit-sicurezza-2026-11-20.md`, M1, M3, M4, M5, B1, B2, B7-B10, B16-B18, I1, I2).

## Migrations (renumber if needed)

| File                                            | What                                                                                                                                   |
|-------------------------------------------------|----------------------------------------------------------------------------------------------------------------------------------------|
| `packages/db/drizzle/0289_sec_session.sql`      | generated: enum value `sign_in_lockout`; tables `auth_rate_limits`, `auth_sign_in_failures`; `author_name` on `messages` and `communications`; five session columns on `schools` with a check |
| `packages/db/drizzle/0290_sec_session_rls.sql`  | custom: RLS and grants of the two auth tables (registro_auth only), grant on the new `schools` columns, trigger `registro_fix_author_name` with backfill, function `registro_revoke_member_sessions` |

Both have snapshots `packages/db/drizzle/meta/0289_snapshot.json`, `packages/db/drizzle/meta/0290_snapshot.json` and entries in
`packages/db/drizzle/meta/_journal.json`. If another group took 0289/0290, renumber both files, their snapshots and the
journal entries (`idx`, `tag`); the custom SQL depends only on 0289. `ALTER TYPE … ADD VALUE` stays
alone in its statement (not used in the same migration).

## Shared files touched (small edits)

- `apps/api/src/app.module.ts`: two controllers (`MySessionsController`, `MemberAccountController`)
  and one provider (`SessionsService`) of the new module `apps/api/src/sessions/`.
- `apps/api/src/main.ts`: security headers hook, `no-store` `onSend` hook, `DOCS_PUBLIC`,
  `fastifyTrustProxy`, `SignInLockout` passed to `registerAuthRoutes`, `takeAddress` on the public limiter.
- `apps/api/src/config.ts`: new variables and `productionChecks`; `PUBLIC_API_URL`, `WEB_ORIGIN`,
  `VIRUS_SCANNER`, `PEC_DRIVER` now default in the final transform (same values in development).
- `apps/api/src/school-context/school-context.guard.ts`: injects `AUTH_DATABASE` too; inactivity,
  last use, closing sessions when no membership is left. `SchoolContext` has an optional `signedInAt`;
  `SessionInfo` has `sessionId`, `signedInAt`, `lastUsedAt` (any other code building a
  `SessionInfo` by hand must add them; none did here).
- `apps/api/src/school-settings/criteria.ts` and `school-settings.controller.ts`: group `SESSION`,
  `GET`/`POST school/session-settings`.
- `apps/api/test/harness.ts`: `SIGN_IN_RATE_LIMIT: '100000'` by default (every test file signs in
  from 127.0.0.1 on one database). New `apps/api/test/config.ts` (`MINIMAL_ENV`, `PRODUCTION_ENV`);
  any new test that loads a production config must start from `PRODUCTION_ENV`.
- `packages/domain/src/vocabulary.ts`, `packages/contracts/src/notifications.ts`,
  `packages/domain/src/notifications.ts`, `apps/web/src/lib/format.ts`: notification kind `sign_in_lockout`.
- `packages/contracts/src/health.ts`: `version` and `database` now optional (additive for readers
  that tolerate missing fields; `/health` returns them unless `HEALTH_DETAILS=false`, the production default).
- `packages/client/src/paths.ts`: regenerated (`pnpm --filter @registro/client generate`); regenerate
  again after merging other groups' endpoints.
- `apps/web/src/app/layout.tsx`: `await connection()` (every page is now rendered per request, needed
  for the CSP nonce). `apps/web/next.config.ts`: `poweredByHeader: false`, `headers()`.
- Not touched: `apps/web/src/components/fields.tsx`, `ui.tsx` (only imported).
- Tests whose counts follow the notification kinds: `packages/domain/src/notifications.test.ts` and
  `apps/api/src/notifications/school-notification-defaults.e2e.test.ts` (28 → 30 rows): a group
  adding another kind adds 2 more.

## Behaviour changes to know at integration

- `TRUST_PROXY=true` now means one hop (`1`), not every hop. Production compose default is `1`.
- With `NODE_ENV=production` the API refuses to start without `VIRUS_SCANNER=clamd` (or `none` with
  `VIRUS_SCANNER_WAIVED=true`), with `PEC_DRIVER=fake`, with a public `AUTH_SECRET`, or with
  `PUBLIC_API_URL`/`WEB_ORIGIN` missing or not `https://`. **The Coolify installation must have these
  variables before deploying** (docs/deploy.md › Variabili controllate in produzione).
- Better Auth's rate limit is on in every environment (it was production only), stored in
  `auth_rate_limits`. A test harness of another group that builds its own config and signs in many
  times should set `SIGN_IN_RATE_LIMIT` high, like `apps/api/test/harness.ts`.
- Sessions last 12 hours from sign-in (`SESSION_MAX_HOURS`) and no longer slide. Inactivity
  (school parameter, 60 min) answers `401 session_expired` from any school route.
- Granting a role with powers (presidenza, register.admin, staff.admin), changing the sign-in
  methods and the principal's handover answer `403 recent_sign_in_required` when the sign-in is
  older than the school's `freshMinutes` (15). Tests that write sessions with an old `createdAt`
  and then call these routes will see it.
- `/api/auth/*` forwards only `AUTH_ROUTES` (routes.ts); a group adding 2FA (SEC-4) must add its
  Better Auth paths there.
- A sign-in counter per account answers `429 sign_in_locked` (with `Retry-After`) after the
  school's threshold, from any address.
- `messages.author_name` and `communications.author_name` are set by a trigger at insert; reads use
  `coalesce(author_name, users.display_name)`.

## Tests run

- `packages/domain`: `packages/domain/src/sessions.test.ts` (5).
- `packages/db`: `packages/db/src/core-model.test.ts`, `packages/db/src/messages.test.ts` (44, new: auth tables hidden from
  the app role, author name fixed at insert).
- `apps/api` new: `apps/api/src/auth/routes.test.ts` (4), `apps/api/src/common/rate-limit.test.ts` (5),
  `apps/api/src/config.test.ts` (+6), `apps/api/src/auth/sign-in-limits.e2e.test.ts` (5),
  `apps/api/src/sessions/sessions.e2e.test.ts` (14), `apps/api/src/common/security-headers.e2e.test.ts` (6).
- `apps/web`: `apps/web/src/lib/security-headers.test.ts` (3), `apps/web/e2e/security.e2e.ts` (6).
  The whole web e2e suite with `next start` on ports 3300/3301 against the private test database
  `registro_test_sec_session`: 90 passed, 3 failed, none from this group: `supplenze … (SUB-7)`
  (the nav now has «Supplenze» and «Supplenze di oggi», from SUB-9), `pagamenti …` (its «Simula il
  pagamento» button exists only in `next dev`), `albo: la presidenza sceglie i giorni…` (passes with
  `next dev`; a timing race of `albo-settings-block.tsx` under `next start`). The last two pass with
  `next dev`.
- Full `pnpm check` with `TURBO_FORCE=true` before each commit (counts in the final report).

## What remains (in the cards)

- SEC-5: re-authentication on the spot (today: sign out and in again); the same freshness on
  `POST school/session-settings` and other sensitive parameters.
- SEC-6: an office screen to change a person's name (endpoint only).
- SEC-3, SEC-13, SEC-17: checks on the real production proxy (`curl -sI`, `TRUST_PROXY=1`) and the
  Coolify variables: human.
- `next build` printed an advisory for next 16.4.2 (known, SEC-19 of another group): not upgraded here.

## Adversarial review (second agent)

Fixes committed on this branch after the review, each with a test that failed before:

- **Lockout bypass by path spelling**: the bridge matched `/api/auth/sign-in/email` on the raw URL
  for the counter but on the URL-parsed path for the allow-list and the forward, so
  `/api/auth/./sign-in/email`, `/api/auth/%2e/sign-in/email`, `/api/auth/x/../sign-in/email` reached
  Better Auth's sign-in without being counted. Now `authPath()` is the one reading
  (`apps/api/src/auth/routes.ts`); test over a real socket in `apps/api/src/auth/sign-in-limits.e2e.test.ts`.
- **Lockout bypass by concurrency**: the counter was read before and written after Better Auth, so
  guesses sent together all passed (12 of 12 with a threshold of 3). Now `SignInLockout.begin()`
  counts the attempt first under `SELECT … FOR UPDATE` and sets the wait at the threshold;
  `finish()` clears it on success, keeps it on 401, gives it back otherwise. `waitSeconds` and
  `failed` are gone (no other caller).
- **Freshness widened by an old session**: `POST school/session-settings` had no recent-sign-in
  rule, so a stale session could set `freshMinutes: 240` and then grant roles. Now the group
  `SESSION` has `recentSignIn: true` (new optional field of `CriteriaGroup`, read by
  `SchoolSettingsService.updateCriteria`).
- **Encoded paths dodged the public limiter and `DOCS_PUBLIC=false`**: Fastify decodes the path for
  routing, so `/%70ublic/…` reached the public routes without the limit and `/%64ocs` reached
  Swagger. The `onRequest` hook now reads the matched route pattern too (`routeOf` in
  `apps/api/src/main.ts`).
- **`/reset-password` limit**: 20 per 15 minutes per address would stop a staff choosing their
  passwords from the school's network on invitation day; now `SIGN_IN_RATE_LIMIT` per minute like
  sign-in (`request-password-reset` keeps 20 per 15 minutes).
