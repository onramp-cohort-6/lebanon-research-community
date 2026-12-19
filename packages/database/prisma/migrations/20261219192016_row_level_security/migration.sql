SET lock_timeout = '5s';

-- Raw SQL Prisma cannot express (task-26): roles, functions, row-level
-- security. Prisma does not see any of it, so `migrate diff` stays empty.
-- Design and reasons: docs/row-level-security.md.

-- The role the API and workers connect as. No password here (it never goes in
-- git): `npm run db:app-role` gives it LOGIN and the password.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'cedar_app') THEN
    CREATE ROLE cedar_app NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END $$;

-- What cedar_app may do: read and write rows, never change the schema. The
-- default privileges grant the same on every table a later migration creates.
GRANT USAGE ON SCHEMA public, private TO cedar_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public, private TO cedar_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public, private TO cedar_app;
-- Prisma's own bookkeeping table is not the app's; the shadow database has no
-- _prisma_migrations table.
DO $$ BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    REVOKE ALL ON public._prisma_migrations FROM cedar_app;
  END IF;
END $$;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO cedar_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO cedar_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA private
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO cedar_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA private
  GRANT USAGE, SELECT ON SEQUENCES TO cedar_app;

-- Helper functions for the policies, in their own schema.
CREATE SCHEMA app;
GRANT USAGE ON SCHEMA app TO cedar_app;

-- The workspace the transaction acts in (set by forWorkspace); NULL when unset.
CREATE FUNCTION app.workspace_id() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT NULLIF(current_setting('app.workspace_id', true), '')::uuid $$;
REVOKE ALL ON FUNCTION app.workspace_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.workspace_id() TO cedar_app;

-- The user the transaction acts for (set by forWorkspace); NULL when unset.
CREATE FUNCTION app.user_id() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT NULLIF(current_setting('app.user_id', true), '')::uuid $$;
REVOKE ALL ON FUNCTION app.user_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.user_id() TO cedar_app;

-- Whether that user belongs to that workspace. SECURITY DEFINER so a policy on
-- membership can call it without recursing into its own policies.
CREATE FUNCTION app.is_member() RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public
  AS $$ SELECT EXISTS (SELECT 1 FROM public.membership m
         WHERE m.workspace_id = app.workspace_id() AND m.user_id = app.user_id()) $$;
REVOKE ALL ON FUNCTION app.is_member() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.is_member() TO cedar_app;

-- Whether that user is an ADMIN of that workspace (same reasons).
CREATE FUNCTION app.is_admin() RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public
  AS $$ SELECT EXISTS (SELECT 1 FROM public.membership m
         WHERE m.workspace_id = app.workspace_id() AND m.user_id = app.user_id()
           AND m.role = 'ADMIN') $$;
REVOKE ALL ON FUNCTION app.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.is_admin() TO cedar_app;

-- Turn the policies on, also for the table owner (FORCE), unless it is a superuser.
ALTER TABLE membership ENABLE ROW LEVEL SECURITY;
ALTER TABLE membership FORCE ROW LEVEL SECURITY;
ALTER TABLE ai_run ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_run FORCE ROW LEVEL SECURITY;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log FORCE ROW LEVEL SECURITY;

-- membership: anyone reads (who is in which club is public directory
-- information, design D6); writes only in the club in scope.
CREATE POLICY membership_select ON membership FOR SELECT TO cedar_app
  USING (true);

-- Join yourself: as MEMBER of an OPEN club, or as the first ADMIN of a new club
-- you founded (a founder who was removed cannot make themselves ADMIN again);
-- add someone else: only an ADMIN of the club in scope.
CREATE POLICY membership_insert ON membership FOR INSERT TO cedar_app
  WITH CHECK (
    workspace_id = (SELECT app.workspace_id()) AND (
      (SELECT app.is_admin())
      OR (user_id = (SELECT app.user_id()) AND (
           (role = 'MEMBER' AND EXISTS (SELECT 1 FROM public.workspace w
              WHERE w.id = membership.workspace_id AND w.join_policy = 'OPEN'))
        OR (role = 'ADMIN' AND EXISTS (SELECT 1 FROM public.workspace w
              WHERE w.id = membership.workspace_id
                AND w.founder_id = (SELECT app.user_id()))
           AND NOT EXISTS (SELECT 1 FROM public.membership m
              WHERE m.workspace_id = membership.workspace_id))))));

-- Change a role: only an ADMIN of the club in scope.
CREATE POLICY membership_update ON membership FOR UPDATE TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_admin()))
  WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_admin()));

-- Remove a member: an ADMIN of the club in scope, or the member leaving.
CREATE POLICY membership_delete ON membership FOR DELETE TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id())
    AND ((SELECT app.is_admin()) OR user_id = (SELECT app.user_id())));

-- ai_run: a member reads their club's rows; with no club, a user reads their
-- own rows, and a row with neither user nor club (a system call's metering,
-- not club data) is readable by anyone.
CREATE POLICY ai_run_select ON ai_run FOR SELECT TO cedar_app
  USING (
    (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member()))
    OR (workspace_id IS NULL
        AND (user_id = (SELECT app.user_id()) OR user_id IS NULL)));

-- ai_run: written in a club by a member, or with no club at all. No UPDATE or
-- DELETE policy: the table is append only.
CREATE POLICY ai_run_insert ON ai_run FOR INSERT TO cedar_app
  WITH CHECK (
    (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member()))
    OR workspace_id IS NULL);

-- audit_log: a member reads their club's rows; with no club (an institution's
-- decision), only the actor reads their own entries.
CREATE POLICY audit_log_select ON audit_log FOR SELECT TO cedar_app
  USING (
    (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member()))
    OR (workspace_id IS NULL AND actor_id = (SELECT app.user_id())));

-- audit_log: written in a club by a member, or with no club (an institution's
-- decision). No UPDATE or DELETE policy: the table is append only.
CREATE POLICY audit_log_insert ON audit_log FOR INSERT TO cedar_app
  WITH CHECK (
    (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member()))
    OR workspace_id IS NULL);
