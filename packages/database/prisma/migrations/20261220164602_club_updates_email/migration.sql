SET lock_timeout = '5s';

-- CreateTable
CREATE TABLE "club_updates_email" (
    "user_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "status" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "club_updates_email_pkey" PRIMARY KEY ("user_id","day")
);

-- AddForeignKey
ALTER TABLE "club_updates_email" ADD CONSTRAINT "club_updates_email_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (task-78)

ALTER TABLE "club_updates_email" ADD CONSTRAINT "club_updates_email_status_check"
  CHECK ("status" IN ('PENDING', 'SENT', 'EMPTY'));

-- The daily club updates email (club-updates.service.ts): what is new in
-- [p_since, p_until) in the clubs p_user belongs to right now, at most p_per_club rows per
-- club and kind, newest first. It crosses clubs, so it is SECURITY DEFINER and
-- returns only what the email shows. Drafts (no paper_id) are private and left out.
-- The window is half-open and fixed by the plan, so a late or retried send
-- leaves later changes to the next day's email instead of showing them twice.
CREATE FUNCTION app.club_updates_for(
  p_user uuid, p_since timestamptz, p_until timestamptz, p_per_club int)
  RETURNS TABLE (
    workspace_id uuid, club_name text, club_slug text,
    item text, title text, at timestamptz, starts_at timestamptz)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
  AS $$
    SELECT r.workspace_id, r.club_name, r.club_slug, r.item, r.title, r.at, r.starts_at
    FROM (
      SELECT u.*, row_number() OVER (
        PARTITION BY u.workspace_id, u.item ORDER BY u.at DESC, u.title) AS rn
      FROM (
        SELECT w.id AS workspace_id, w.name AS club_name, w.slug AS club_slug,
          CASE WHEN s.created_at >= p_since AND s.created_at < p_until THEN 'SESSION_NEW'
               ELSE 'SESSION_CHANGED' END AS item,
          s.title AS title,
          CASE WHEN s.created_at >= p_since AND s.created_at < p_until THEN s.created_at
               ELSE s.updated_at END AS at,
          s.starts_at AS starts_at
        FROM public.membership m
        JOIN public.workspace w ON w.id = m.workspace_id
        JOIN public.club_session s ON s.workspace_id = w.id
        WHERE m.user_id = p_user
          AND s.starts_at > now()
          AND ((s.created_at >= p_since AND s.created_at < p_until)
            OR (s.updated_at >= p_since AND s.updated_at < p_until))
        UNION ALL
        SELECT w.id, w.name, w.slug, 'PAPER', p.title, wp.created_at, NULL::timestamptz
        FROM public.membership m
        JOIN public.workspace w ON w.id = m.workspace_id
        JOIN public.workspace_paper wp ON wp.workspace_id = w.id
        JOIN public.paper p ON p.id = wp.paper_id
        WHERE m.user_id = p_user
          AND wp.paper_id IS NOT NULL
          AND wp.created_at >= p_since AND wp.created_at < p_until
      ) u
    ) r
    WHERE r.rn <= p_per_club
    ORDER BY r.club_name, r.item, r.at DESC $$;
REVOKE ALL ON FUNCTION app.club_updates_for(uuid, timestamptz, timestamptz, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.club_updates_for(uuid, timestamptz, timestamptz, int) TO cedar_app;
