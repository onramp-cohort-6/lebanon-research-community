SET lock_timeout = '5s';

-- CreateTable
CREATE TABLE "post" (
    "id" UUID NOT NULL,
    "author_user_id" UUID,
    "author_organization_id" UUID,
    "category" TEXT NOT NULL,
    "visibility" TEXT NOT NULL,
    "workspace_id" UUID,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "post_author_user_id_created_at_idx" ON "post"("author_user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "post_author_organization_id_created_at_idx" ON "post"("author_organization_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "post" ADD CONSTRAINT "post_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post" ADD CONSTRAINT "post_author_organization_id_fkey" FOREIGN KEY ("author_organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post" ADD CONSTRAINT "post_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Raw SQL Prisma cannot express (task-41): checks, the feed's partial indexes
-- and row-level security. DATABASE_DESIGN.md section 10, row-level-security.md D14.
ALTER TABLE "post"
  ADD CONSTRAINT "post_one_author_check"
    CHECK (num_nonnulls("author_user_id", "author_organization_id") = 1),
  ADD CONSTRAINT "post_workspace_visibility_check"
    CHECK (("visibility" = 'WORKSPACE') = ("workspace_id" IS NOT NULL)),
  ADD CONSTRAINT "post_visibility_check"
    CHECK ("visibility" IN ('PUBLIC', 'WORKSPACE')),
  ADD CONSTRAINT "post_category_check"
    CHECK ("category" IN ('ANNOUNCEMENT', 'CALL_FOR_PAPERS', 'EVENT', 'OPENING', 'ACHIEVEMENT', 'DISCUSSION')),
  ADD CONSTRAINT "post_body_check"
    CHECK (char_length("body") BETWEEN 1 AND 3000);

-- The feed reads its public and its club half separately, each from its own
-- index. The second also covers the workspace foreign key.
CREATE INDEX "post_public_feed_idx" ON "post" ("created_at" DESC, "id" DESC)
  WHERE "visibility" = 'PUBLIC';
CREATE INDEX "post_workspace_feed_idx" ON "post" ("workspace_id", "created_at" DESC, "id" DESC)
  WHERE "visibility" = 'WORKSPACE';

-- Whether the user the transaction acts for is an admin of the whole
-- institution (not only of a unit). organization_admin has no row-level
-- security, so this needs no SECURITY DEFINER.
CREATE FUNCTION app.is_organization_admin(target uuid) RETURNS boolean LANGUAGE sql STABLE
  SET search_path = pg_catalog, public
  AS $$ SELECT EXISTS (SELECT 1 FROM public.organization_admin a
         JOIN public.organization o ON o.id = a.organization_id AND o.status = 'ACTIVE'
         WHERE a.organization_id = target AND a.unit_id IS NULL
           AND a.user_id = app.user_id()) $$;
REVOKE ALL ON FUNCTION app.is_organization_admin(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.is_organization_admin(uuid) TO cedar_app;

ALTER TABLE "post" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "post" FORCE ROW LEVEL SECURITY;

-- Read: a public post by anyone, a club's by its members. The feed spans the
-- reader's clubs, so it runs in forUser. Their clubs are read once per query,
-- not with app.is_member_of() on every row: a filtered feed scans many rows.
CREATE POLICY post_select ON post FOR SELECT TO cedar_app
  USING (visibility = 'PUBLIC' OR workspace_id IN (
    SELECT m.workspace_id FROM public.membership m
     WHERE m.user_id = (SELECT app.user_id())));

-- Write: in your own name, publicly or in the club in scope; or, publicly
-- only, as an institution you administer.
CREATE POLICY post_insert ON post FOR INSERT TO cedar_app
  WITH CHECK (
    (author_user_id = (SELECT app.user_id())
      AND (workspace_id IS NULL
        OR (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member()))))
    OR (workspace_id IS NULL AND app.is_organization_admin(author_organization_id)));

-- Delete: your own, or your institution's. No UPDATE policy: a post is not edited.
CREATE POLICY post_delete ON post FOR DELETE TO cedar_app
  USING (author_user_id = (SELECT app.user_id())
    OR app.is_organization_admin(author_organization_id));
