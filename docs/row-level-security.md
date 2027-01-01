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

`membership`, `ai_run`, `audit_log` (migration `20261219192016_row_level_security`),
and `join_request`, `workspace_paper`, `stored_file`, `club_session`,
`club_rating` (migration `20261220120000_rls_club_tables`, D11),
`invitation` (its own migration, D12), and
`paper_chunk` (migration `20261220150000_paper_chunks`, task-20), and
`paper_chat`, `chat_message`, `chat_citation` (migration `chat`, task-27, D11),
`paper_note` (migration `paper_note`, task-31),
`paper_read` (migration `paper_read`, task-18, D11), and
`workspace_subtopic` (migration `topics`, task-25), and
`post` (migration `post`, task-41, D14).
`workspace` itself stays public:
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
  of an OPEN club, or as the first ADMIN of a new club you founded. The database itself then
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
  Reading is limited: an `ai_run` row is read by its own user
  (`user_id = app.user_id()`), and by anyone when it has no user either (a
  system call's metering, not club data); an `audit_log` row is read only by
  its actor (`actor_id = app.user_id()`); a `stored_file` row only by its
  own user.
- **Why a user must be set to write them.** `INSERT ... RETURNING` (Prisma's
  `create`) checks the new row against the `SELECT` policy too, so a row that
  its writer could not read back is refused. Rows with no workspace that
  belong to a user are therefore written through `prisma.forUser(userId, ...)`,
  which sets `app.user_id` for the transaction and returns the row. A row with
  neither workspace nor user needs no scope.
- `audit_log` and `ai_run` are append only: no `UPDATE` or `DELETE` policy.

D8. **Queries that change.** Everything else already runs in `forWorkspace`.

- **The AI meter** (`ai.service.ts`): it counts and records `ai_run` rows of a
  workspace outside a scope. Each count, and each insert, moves into its own
  short `forWorkspace` call, kept outside the model call as AGENTS.md requires.
  A call inside a workspace now needs the user it acts for (RLS shows a club's
  rows only to a member), and `AiService` throws without one. A row with no
  workspace and a user is written through `forUser`; a row with neither is
  written as it is.
- **The deleted-while-the-call-ran fallback changes.** When the user is gone,
  no member is left to act for the workspace, so the row is kept with no user
  and no workspace (and a warning naming the workspace); before, it kept the
  workspace. When only the workspace is gone, the row keeps the user and is
  written through `forUser`.
- **Creating a club** (`clubs.service.ts`): today it is one nested statement.
  It becomes one transaction that sets the user, inserts the workspace, sets it
  as the scope, and inserts the founder's ADMIN membership. A small
  `prisma.forNewWorkspace(userId, data)` keeps `set_config` out of feature
  code.
- **Audit rows for institution decisions** (`achievements.service.ts`): the
  decision's transaction runs through `prisma.forUser(adminId, ...)` instead of
  `$transaction`, so the audit row can be read back by its actor (D7).

D9. **Tests.**

- **Fixtures:** e2e fixtures that write tenant tables directly (8 files today)
  go through a test-only owner client (`test/owner-prisma.ts`, from the
  `packages/database` URL). The app under test connects as `cedar_app`.
- **New RLS file** (`test/row-level-security.e2e-spec.ts`), as `cedar_app`:
  - with no scope, every tenant table except `membership` (public by D6) returns nothing and refuses an insert;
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

D11. **The club tables** (added Dec 20, when #39, #31, #43 and #45 had merged).

- `join_request`: in the club in scope, an ADMIN reads and decides every
  request; the person asking (not a member yet) reads, files and withdraws only
  their own PENDING request. A plain member sees none.
- `workspace_paper`: the plain D5 rule. Who may add or remove stays in the app.
- `paper_chunk` (task-20): the plain D5 rule. The indexing job writes it in
  scope as the member who added the paper, with raw SQL for the vector, so
  the policy is what stops a chunk landing in another club; a composite
  foreign key ties each chunk to a paper of the same workspace.
- `paper_chat`, `chat_message`, `chat_citation` (task-27): a chat is its
  author's only. The policy is the D5 rule plus `user_id = app.user_id()`
  (every row carries the chat author's `user_id`), so another member of the
  same club sees nothing, and a member who left the club loses their chats.
  Composite foreign keys tie messages and citations to a chat and a paper of
  the same workspace.
- `paper_note` (task-31): the D5 rule, and a `PRIVATE` note is read by its
  author only, moderators and admins included. A member writes in their own
  name and changes their own notes; a moderator (`app.is_moderator()`) also
  changes a shared one, to delete or pin it. That a moderator does not edit the
  words stays in the app. No DELETE policy: the app blanks a note, it never
  removes the row.
- `club_session`: written by a member in scope (the app checks the moderator
  role). Read in scope by a member, or with no scope across the clubs the user
  belongs to: `GET /me/sessions` runs in `forUser`.
- `paper_read` (task-18): which papers a member opened, private to them. Written
  in scope by that member. Read by them in scope or, with no scope, across the
  clubs they still belong to: `GET /me/reading` runs in `forUser`. The papers
  themselves are then read in each club's own scope (`workspace_paper` keeps the
  plain rule). No DELETE policy: a row goes with its paper, club or user.
- `club_rating`: private to its author. A member reads and writes only their
  own rating in the club in scope; the club page reads the counters on
  `workspace`.
- `stored_file` (D7): an avatar is readable by anyone; a file with no
  workspace by its owner; a paper PDF by its club's members (opened by id, so
  keyed on the row's workspace) and its uploader. Written by its owner only,
  into no workspace or a club they belong to; removed by its owner, or by a
  member of its club in scope (a draft's PDF goes with the paper).
  `FilesService` runs its reads and writes in `forUser`.
- `app.is_member_of(workspace)`: the per-row membership check behind the
  reads outside a scope (a paper PDF, my sessions, my reading), `SECURITY DEFINER` like
  `app.is_member()`.
- **System jobs across clubs** (the "Not in this task" trigger below): the
  nightly ranking reads per-club totals through `app.club_rating_totals()`, and
  the hourly file cleanup lists abandoned files through `app.abandoned_files()`
  and removes each as its owner, and the daily club updates email reads what is
  new in a person's current clubs through `app.club_updates_for()` (task-78). All are `SECURITY DEFINER` functions that
  return only what the job needs, never a single rating.

D12. **`invitation`** (task-14). The person invited is not a member yet, so two
rules reach outside the club's members:

- **Read** by an ADMIN of the club in scope, and by the person it was sent to:
  by account, or by their account's email (`app.is_invitee()`). They find it by
  its token in `forUser`, before any club is in scope. A plain member sees none.
- **Sent and withdrawn** by an ADMIN in scope. **Changed** only by the person
  invited, and only from open to accepted. A policy cannot compare the old row
  with the new one, so `cedar_app` may update only `accepted_at` and
  `updated_at`: the role and the rest of the offer never change.
- **`membership_insert` has one more way in** (D6): yourself, while an invitation
  to the club in scope is open for you, and only with the role it offers. So the
  membership is inserted before the invitation is marked accepted, in one
  transaction.
- The invitation email is a job that acts for the admin who sent it: the mail
  worker reads the row in `forWorkspace(workspaceId, invitedById)`, both from
  the job.

D13. **`workspace_subtopic`** (task-25). A club's topic tags are public
directory information, like membership: **read** by anyone (the club cards and
the directory filter run outside any scope), **added and removed** only by an
ADMIN of the club in scope. No UPDATE policy: the set is replaced.

D14. **`post`** (task-41), the first table that mixes public and club rows.

- **Read:** a public post by anyone, a club's by its members. The feed spans the
  reader's clubs, so it runs in `forUser`. The policy reads the person's clubs
  once per query instead of calling `app.is_member_of()` on each row, because a
  filtered feed can scan thousands.
  Its author too, after leaving the club, so they can still open and delete
  what they wrote (it is no longer in their feed).
- **Written** in your own name, publicly or in the club in scope; or as an
  institution you administer (`app.is_organization_admin()`, whole institution,
  not a unit), publicly only.
- **Deleted** by its author, an admin of the institution it is from, or, for a
  club post, a moderator or admin of that club in its scope (`app.is_moderator()`;
  the club's `audit_log` records it as `CLUB_POST_DELETED`). No UPDATE policy: a
  post is not edited.

D15. **Papers people add** (task-114). `paper_submission` is read by its
submitter and platform admins (`app.is_platform_admin()`), `paper_review_item`
by platform admins, `paper_authorship` by everyone. A submitter inserts their
own submission as `CHECKING` and may delete it; a person may delete their own
authorship. There is no UPDATE policy: decisions go only through
`app.decide_paper_review()`, which is `SECURITY DEFINER` and refuses anyone but
a platform admin, and that admin on their own paper or an author they have. The background check runs in
`forUser` as the submitter and writes through `app.finish_paper_check()`, once
per submission (task-115). Its sweep finds lost checks through
`app.stuck_paper_submissions()`, which returns ids only.

## Production

- The owner (`postgres`, or the managed database's admin user) runs the
  migrations: `npm run db:deploy`. They create the `cedar_app` role with no
  password and no login.
- Once per database, after the migrations, run `npm run db:app-role` with a
  strong `CEDAR_APP_PASSWORD` (not the local `cedar_app`). It is safe to
  re-run, for example to rotate the password.
- The API and workers' `DATABASE_URL` uses `cedar_app`. The migration and seed
  jobs keep the owner's URL. `TEST_OWNER_DATABASE_URL` exists only for e2e
  fixtures: the server never has it.
- The `SECURITY DEFINER` functions in `app` (`is_member`, `is_admin`, `is_moderator`,
  `is_member_of`, `club_rating_totals`, `abandoned_files`, `club_updates_for`, `decide_paper_review`,
  `finish_paper_check`, `stuck_paper_submissions`) run as the owner.
  Locally and in CI the owner is a superuser, which RLS does not bind. On a
  managed database whose owner is not a superuser, `FORCE` binds it too, so
  those functions would see no rows: give the function owner `BYPASSRLS` (or
  move the functions to a role that has it) before going live.
- `FORCE ROW LEVEL SECURITY` binds the owner too unless it is a superuser (D3).
  On a managed database whose owner is not a superuser, a data migration that
  touches tenant rows must set the scope first (`set_config('app.workspace_id',
..., true)` and `app.user_id`) inside its transaction.

## Not in this task

- **Cross-workspace background jobs** (digests, recommendations). Jobs today
  only send mail. Later rule: a job acts for the user who started it, in
  `forWorkspace`. A scheduled job that spans clubs is decided when the first
  one exists (Decision Log trigger).
- **Mixed-visibility tables** (PROJECT_CONTEXT §5.6): their policies come with
  them. `post` is D14.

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
