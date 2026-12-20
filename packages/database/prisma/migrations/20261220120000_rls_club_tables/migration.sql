SET lock_timeout = '5s';

-- Raw SQL Prisma cannot express (task-26): row-level security for the tenant
-- tables that landed after 20261219192016_row_level_security, or that sort
-- before it but were not covered there (join_request, workspace_paper,
-- stored_file, club_session, club_rating). Design: docs/row-level-security.md.
-- cedar_app already has its grants on them (ALTER DEFAULT PRIVILEGES, or the
-- GRANT ON ALL TABLES for the older ones).

-- Whether the user the transaction acts for belongs to a given workspace. Used
-- where a row is read outside a workspace scope but only by that row's club
-- members (a paper PDF opened by id, "my sessions"). SECURITY DEFINER for the
-- same reason as app.is_member(): no recursion into membership's policies.
CREATE FUNCTION app.is_member_of(target uuid) RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public
  AS $$ SELECT EXISTS (SELECT 1 FROM public.membership m
         WHERE m.workspace_id = target AND m.user_id = app.user_id()) $$;
REVOKE ALL ON FUNCTION app.is_member_of(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.is_member_of(uuid) TO cedar_app;

ALTER TABLE join_request ENABLE ROW LEVEL SECURITY;
ALTER TABLE join_request FORCE ROW LEVEL SECURITY;
ALTER TABLE workspace_paper ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_paper FORCE ROW LEVEL SECURITY;
ALTER TABLE stored_file ENABLE ROW LEVEL SECURITY;
ALTER TABLE stored_file FORCE ROW LEVEL SECURITY;
ALTER TABLE club_session ENABLE ROW LEVEL SECURITY;
ALTER TABLE club_session FORCE ROW LEVEL SECURITY;
ALTER TABLE club_rating ENABLE ROW LEVEL SECURITY;
ALTER TABLE club_rating FORCE ROW LEVEL SECURITY;

-- join_request (D5 plus the not-yet-member case): in the club in scope, an
-- ADMIN reads and decides every request; the person asking (not a member yet)
-- reads, files and withdraws only their own PENDING request.
CREATE POLICY join_request_select ON join_request FOR SELECT TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id())
    AND ((SELECT app.is_admin()) OR user_id = (SELECT app.user_id())));
CREATE POLICY join_request_insert ON join_request FOR INSERT TO cedar_app
  WITH CHECK (workspace_id = (SELECT app.workspace_id())
    AND user_id = (SELECT app.user_id()) AND status = 'PENDING');
CREATE POLICY join_request_update ON join_request FOR UPDATE TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_admin()))
  WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_admin()));
CREATE POLICY join_request_delete ON join_request FOR DELETE TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id())
    AND ((SELECT app.is_admin())
      OR (user_id = (SELECT app.user_id()) AND status = 'PENDING')));

-- workspace_paper: the plain tenant rule (D5). Roles (who may add or remove)
-- stay in the app.
CREATE POLICY workspace_paper_all ON workspace_paper FOR ALL TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member()))
  WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member()));

-- club_session: written in the club in scope by a member (the app checks the
-- moderator role); read by a member, in scope or, with no scope, across the
-- clubs the user belongs to (GET /me/sessions runs in forUser).
CREATE POLICY club_session_select ON club_session FOR SELECT TO cedar_app
  USING (workspace_id = COALESCE((SELECT app.workspace_id()), workspace_id)
    AND app.is_member_of(workspace_id));
CREATE POLICY club_session_insert ON club_session FOR INSERT TO cedar_app
  WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member()));
CREATE POLICY club_session_update ON club_session FOR UPDATE TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member()))
  WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member()));
CREATE POLICY club_session_delete ON club_session FOR DELETE TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member()));

-- club_rating: a rating is private to its author (the club page shows only
-- the counters on workspace). A member reads and writes their own rating in
-- the club in scope; the nightly recount reads totals through
-- app.club_rating_totals() below.
CREATE POLICY club_rating_own ON club_rating FOR ALL TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member())
    AND user_id = (SELECT app.user_id()))
  WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member())
    AND user_id = (SELECT app.user_id()));

-- stored_file (D7): an avatar is readable by anyone; a file with no workspace
-- by its owner; a paper PDF by the members of its workspace (opened by id
-- outside a scope, so keyed on the row's workspace) and by its uploader.
-- Written only by its owner (in forUser), into no workspace or one they
-- belong to; removed by its owner, or by a member of its club in scope (a
-- draft's PDF goes with the paper). The app still checks roles and READY.
CREATE POLICY stored_file_select ON stored_file FOR SELECT TO cedar_app
  USING (purpose = 'AVATAR'
    OR owner_id = (SELECT app.user_id())
    OR (workspace_id IS NOT NULL AND app.is_member_of(workspace_id)));
CREATE POLICY stored_file_insert ON stored_file FOR INSERT TO cedar_app
  WITH CHECK (owner_id = (SELECT app.user_id())
    AND (workspace_id IS NULL OR app.is_member_of(workspace_id)));
CREATE POLICY stored_file_update ON stored_file FOR UPDATE TO cedar_app
  USING (owner_id = (SELECT app.user_id()))
  WITH CHECK (owner_id = (SELECT app.user_id())
    AND (workspace_id IS NULL OR app.is_member_of(workspace_id)));
CREATE POLICY stored_file_delete ON stored_file FOR DELETE TO cedar_app
  USING (owner_id = (SELECT app.user_id())
    OR (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member())));

-- System jobs that span every club and user, read through SECURITY DEFINER
-- functions that return only what the job needs. They run as the owner, which
-- RLS does not bind locally and in CI (a superuser). See docs, Production.

-- The nightly ranking (ranking.service.ts): per-club rating totals, never a
-- single rating.
CREATE FUNCTION app.club_rating_totals(clubs uuid[])
  RETURNS TABLE (
    workspace_id uuid,
    rating_count int, rating_sum int,
    clarity_count int, clarity_sum int,
    activity_count int, activity_sum int,
    mentorship_count int, mentorship_sum int)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
  AS $$
    SELECT w.id,
      COUNT(r.user_id)::int, COALESCE(SUM(r.stars), 0)::int,
      COUNT(r.clarity)::int, COALESCE(SUM(r.clarity), 0)::int,
      COUNT(r.activity)::int, COALESCE(SUM(r.activity), 0)::int,
      COUNT(r.mentorship)::int, COALESCE(SUM(r.mentorship), 0)::int
    FROM public.workspace w
    LEFT JOIN public.club_rating r ON r.workspace_id = w.id
    WHERE w.id = ANY(clubs)
    GROUP BY w.id $$;
REVOKE ALL ON FUNCTION app.club_rating_totals(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.club_rating_totals(uuid[]) TO cedar_app;

-- The hourly file cleanup (files.service.ts): uploads never completed, and
-- avatars no one uses, with their owner so each is then removed in forUser.
CREATE FUNCTION app.abandoned_files(cutoff timestamptz, max_rows int)
  RETURNS TABLE (id uuid, object_key text, owner_id uuid, workspace_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
  AS $$
    SELECT f.id, f.object_key, f.owner_id, f.workspace_id
    FROM public.stored_file f
    WHERE (f.status = 'PENDING' AND f.created_at < cutoff)
       OR (f.status = 'READY' AND f.purpose = 'AVATAR' AND f.uploaded_at < cutoff
           AND NOT EXISTS (SELECT 1 FROM public.user_account u
                           WHERE u.avatar_file_id = f.id))
    LIMIT max_rows $$;
REVOKE ALL ON FUNCTION app.abandoned_files(timestamptz, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.abandoned_files(timestamptz, int) TO cedar_app;
