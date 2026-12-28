SET lock_timeout = '5s';

-- Raw SQL Prisma cannot express (task-41, review of #104): row-level security.
-- An author keeps their own post after leaving its club, so they can still
-- open and delete it; a club's moderators and admins can delete a member's
-- post in that club, in the club's scope. row-level-security.md D14.
DROP POLICY post_select ON post;
CREATE POLICY post_select ON post FOR SELECT TO cedar_app
  USING (visibility = 'PUBLIC'
    OR author_user_id = (SELECT app.user_id())
    OR workspace_id IN (
      SELECT m.workspace_id FROM public.membership m
       WHERE m.user_id = (SELECT app.user_id())));

DROP POLICY post_delete ON post;
CREATE POLICY post_delete ON post FOR DELETE TO cedar_app
  USING (author_user_id = (SELECT app.user_id())
    OR app.is_organization_admin(author_organization_id)
    OR (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_moderator())));
