# Row-level security: the second lock (task-26)

## Why

Today one piece of code keeps clubs apart: `forWorkspace` adds the club filter
to every query. A query written outside it, raw SQL, or a bug in the filter
would show one club's rows to another. Row-level security (RLS) makes
PostgreSQL refuse those rows too, using the `app.workspace_id` and
`app.user_id` that `forWorkspace` already sets on every transaction.

RLS is skipped entirely for the table owner and for superusers, and the API
connects as `postgres`, so today a policy would do nothing and tests would pass
for the wrong reason (`docs/schema-review.md` §1). Most of this task is
therefore about who connects, not only about policies.

## What is a tenant table

On `main`: `membership`, `ai_run`, `audit_log`. Arriving: `join_request` (#39),
`workspace_paper` and `stored_file` (#31). `workspace` itself stays public:
the directory card reads it (PROJECT_CONTEXT §5.5), and it holds nothing
private.

## Decisions

D1. **Two database roles.**

- `postgres` (owner) runs migrations, seeds and test fixtures.
- New `cedar_app` (not owner, no `BYPASSRLS`) is what the API and workers
  connect as.
- `apps/api/.env` `DATABASE_URL` points at `cedar_app`.
  `packages/database/.env` keeps `postgres`, so `db:migrate`, `db:seed` and
  `db:demo` don't change.
- The compose `api` service gets `cedar_app` and `migrate` keeps `postgres`;
  CI's e2e job does the same.

D2. **Who creates `cedar_app`.**

- The migration creates it with `NOLOGIN` if it is missing, and grants
  `SELECT, INSERT, UPDATE, DELETE` on the `public` and `private` tables.
- It also sets `ALTER DEFAULT PRIVILEGES`, so every later table is granted
  without anyone remembering to.
- The password never goes in git. A small script, `npm run db:app-role`, run by
  `npm run setup` and CI, gives the role `LOGIN` and the password from
  `CEDAR_APP_PASSWORD` (`.env.example`: `cedar_app`, for local use only).
- In production it is run once, and the runbook says so.

D3. **`FORCE ROW LEVEL SECURITY` on every tenant table.**

- `FORCE` also binds the owner, unless the owner is a superuser.
- Locally `postgres` is a superuser, so seeds and fixtures still work.
- On a managed database whose owner is not a superuser, a data migration
  touching tenant rows would need to set the scope first. The runbook says so.

D4. **Two helper functions** in a `app` schema, `STABLE`, read only:

- `app.workspace_id()` and `app.user_id()`: the settings as uuid, NULL when
  unset;
- `app.is_member()`: whether `app.user_id()` has a membership in
  `app.workspace_id()`. It is `SECURITY DEFINER` with a fixed `search_path`,
  so policies on `membership` can call it without recursion.
- Policies call them as `(SELECT app.is_member())`, so Postgres evaluates them
  once per query, not once per row.

D5. **The policy for a plain tenant table** (`join_request`, `workspace_paper`,
and every later private table):

```sql
USING      (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member()))
WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member()))
```

With no scope set, nothing is visible and nothing can be written (AC 2).
`join_request` adds the case of someone who is not a member yet: they may read,
insert and delete their own row (`user_id = app.user_id()`).

D6. **`membership`: readable by everyone, written only in scope.**
(Recommended; the alternative is below.) Who belongs to which club is already
public directory information:

- member counts on the cards;
- the clubs on a person's profile (AGENTS.md lists both).

So `SELECT` is open (`USING (true)`). Then the guard's membership check, "my
workspaces", the profile's clubs and the card counts keep working with no
change and no extra transaction per request.

Writes are locked:

- **Insert yourself:** allowed only into the club in scope, and only as MEMBER
  of an OPEN club, or as ADMIN of a club you founded. The database itself then
  refuses joining an approval club without a decision.
- **Insert someone else:** only an ADMIN of the club in scope.
- **Change a role or remove a member:** an ADMIN, or yourself leaving.

_Alternative:_ membership is readable only in scope. It is stricter, but every
one of those four reads moves into a new `forUser` transaction or a
`SECURITY DEFINER` function. That means one more transaction on every
workspace request (the guard), and about six call sites change. I don't think
it is worth it while membership holds nothing private.

D7. **Rows with no workspace** (`ai_run`, `audit_log`, `stored_file` for
avatars):

- **In scope:** the D5 rule applies.
- **Outside scope:** a row with `workspace_id IS NULL` may be inserted.
  `ai_run` and `stored_file` rows can be read only by their own user
  (`user_id = app.user_id()`). `audit_log` is append only; nobody reads it
  through the API yet.

D8. **Queries that change.** Everything else already runs in `forWorkspace`.

- **The AI meter** (`ai.service.ts`): it counts and records `ai_run` rows of a
  workspace outside a scope. Each count, and each insert, moves into its own
  short `forWorkspace` call, kept outside the model call as AGENTS.md requires.
- **Creating a club** (`clubs.service.ts`): today it is one nested statement.
  It becomes one transaction that sets the user, inserts the workspace, sets it
  as the scope, and inserts the founder's ADMIN membership. A small
  `prisma.forNewWorkspace(userId, data)` keeps `set_config` out of feature
  code.
- **Audit rows for institution decisions** (`achievements.service.ts`): no
  change, D7 allows them.

D9. **Tests.**

- **Fixtures:** e2e fixtures that write tenant tables directly (8 files today)
  go through a test-only owner client (`test/owner-prisma.ts`, from the
  `packages/database` URL). The app under test connects as `cedar_app`.
- **New RLS file** (`test/row-level-security.e2e-spec.ts`), as `cedar_app`:
  - with no scope, every tenant table returns nothing and refuses an insert;
  - with another club's scope, nothing is visible;
  - a non-member with a scope set sees nothing;
  - self-joining an approval club is refused;
  - **a catalogue check:** every table with a `workspace_id` column has RLS
    enabled and forced and at least one policy, so #31's tables, and any
    later one, fail CI until they get their policies.
- **The isolation suite** (`workspace-isolation`) runs as `cedar_app` (AC 6),
  and so does the whole e2e run.

D10. **Prisma.** Policies, roles, functions and grants are raw SQL appended to
the generated migration. That migration is empty on the Prisma side, so it is
created with `--create-only`, which needs a reviewer's approval. Prisma does
not see any of it, so `migrate diff` stays empty (AC 3).

## Not in this task

- **Cross-workspace background jobs** (digests, recommendations). Jobs today
  only send mail. Later rule: a job acts for the user who started it, in
  `forWorkspace`. A scheduled job that spans clubs is decided when the first
  one exists (Decision Log trigger).
- **Mixed-visibility tables** (public papers, posts, PROJECT_CONTEXT §5.6).
  They don't exist yet, and their policies come with them.

## Order and size

- **Merge order:** after #39 and #31, so their tables get policies in this
  migration rather than in a follow-up. The catalogue test enforces it either
  way.
- **Estimate:** about 200 lines of SQL, about 150 lines of app changes, and the
  fixture change across 8 test files, about 1,000 lines in all (under the
  1,500 limit).
- **Risk:** a missed case shows as an empty page, not an error. The whole e2e
  suite running as `cedar_app` is what catches it.

## Decision Log lines it would add

- 2026-12-19 — The API connects as `cedar_app`, not the owner; tenant tables
  have `FORCE ROW LEVEL SECURITY` with policies on `app.workspace_id` and
  membership — the owner skips every policy, so RLS would otherwise do nothing.
- 2026-12-19 — `membership` stays readable by everyone, with writes limited to
  the club in scope — who is in which club is public directory information, and
  hiding it would add a transaction to every workspace request.
- 2026-12-19 — A test fails CI when a table with `workspace_id` has no forced
  RLS and policy — new tenant tables cannot ship without the second lock.
