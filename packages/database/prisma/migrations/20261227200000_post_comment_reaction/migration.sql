SET lock_timeout = '5s';

-- CreateTable
CREATE TABLE "post_comment" (
    "id" UUID NOT NULL,
    "post_id" UUID NOT NULL,
    "parent_id" UUID,
    "user_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_comment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "post_reaction" (
    "post_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_reaction_pkey" PRIMARY KEY ("post_id","user_id")
);

-- CreateIndex
CREATE INDEX "post_comment_post_created_at_idx" ON "post_comment"("post_id", "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "post_comment_parent_idx" ON "post_comment"("post_id", "parent_id");

-- CreateIndex
CREATE INDEX "post_comment_user_id_idx" ON "post_comment"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "post_comment_post_id_id_key" ON "post_comment"("post_id", "id");

-- CreateIndex
CREATE INDEX "post_reaction_user_id_idx" ON "post_reaction"("user_id");

-- AddForeignKey
ALTER TABLE "post_comment" ADD CONSTRAINT "post_comment_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_comment" ADD CONSTRAINT "post_comment_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_comment" ADD CONSTRAINT "post_comment_parent_fkey" FOREIGN KEY ("post_id", "parent_id") REFERENCES "post_comment"("post_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_reaction" ADD CONSTRAINT "post_reaction_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_reaction" ADD CONSTRAINT "post_reaction_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (task-59): checks and row-level security,
-- docs/row-level-security.md D15.
ALTER TABLE "post_comment" ADD CONSTRAINT "post_comment_body_check"
  CHECK (CASE WHEN "deleted_at" IS NULL THEN char_length("body") BETWEEN 1 AND 2000 ELSE "body" = '' END);
ALTER TABLE "post_reaction" ADD CONSTRAINT "post_reaction_type_check"
  CHECK ("type" IN ('LIKE', 'CONGRATULATE'));

-- Comments and reactions are for whoever finds the post in their feed: everyone
-- for a public post, the members of today for a club's. An author who left the
-- club still reads their post (post_select), but not its discussion. You write
-- in your own name, and change only what is yours.
-- post_comment has no DELETE policy: the app blanks a comment and keeps the
-- row. A deleted post, club or account still cascades.
ALTER TABLE post_comment ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_comment FORCE ROW LEVEL SECURITY;
CREATE POLICY post_comment_read ON post_comment FOR SELECT TO cedar_app
  USING (EXISTS (SELECT 1 FROM public.post p WHERE p.id = post_id
    AND (p.visibility = 'PUBLIC' OR p.workspace_id IN (
      SELECT m.workspace_id FROM public.membership m
       WHERE m.user_id = (SELECT app.user_id())))));
CREATE POLICY post_comment_write ON post_comment FOR INSERT TO cedar_app
  WITH CHECK (user_id = (SELECT app.user_id())
    AND EXISTS (SELECT 1 FROM public.post p WHERE p.id = post_id
    AND (p.visibility = 'PUBLIC' OR p.workspace_id IN (
      SELECT m.workspace_id FROM public.membership m
       WHERE m.user_id = (SELECT app.user_id())))));
CREATE POLICY post_comment_change ON post_comment FOR UPDATE TO cedar_app
  USING (user_id = (SELECT app.user_id()))
  WITH CHECK (user_id = (SELECT app.user_id())
    AND EXISTS (SELECT 1 FROM public.post p WHERE p.id = post_id
    AND (p.visibility = 'PUBLIC' OR p.workspace_id IN (
      SELECT m.workspace_id FROM public.membership m
       WHERE m.user_id = (SELECT app.user_id())))));

ALTER TABLE post_reaction ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_reaction FORCE ROW LEVEL SECURITY;
CREATE POLICY post_reaction_read ON post_reaction FOR SELECT TO cedar_app
  USING (EXISTS (SELECT 1 FROM public.post p WHERE p.id = post_id
    AND (p.visibility = 'PUBLIC' OR p.workspace_id IN (
      SELECT m.workspace_id FROM public.membership m
       WHERE m.user_id = (SELECT app.user_id())))));
CREATE POLICY post_reaction_write ON post_reaction FOR INSERT TO cedar_app
  WITH CHECK (user_id = (SELECT app.user_id())
    AND EXISTS (SELECT 1 FROM public.post p WHERE p.id = post_id
    AND (p.visibility = 'PUBLIC' OR p.workspace_id IN (
      SELECT m.workspace_id FROM public.membership m
       WHERE m.user_id = (SELECT app.user_id())))));
CREATE POLICY post_reaction_change ON post_reaction FOR UPDATE TO cedar_app
  USING (user_id = (SELECT app.user_id()))
  WITH CHECK (user_id = (SELECT app.user_id())
    AND EXISTS (SELECT 1 FROM public.post p WHERE p.id = post_id
    AND (p.visibility = 'PUBLIC' OR p.workspace_id IN (
      SELECT m.workspace_id FROM public.membership m
       WHERE m.user_id = (SELECT app.user_id())))));
CREATE POLICY post_reaction_delete ON post_reaction FOR DELETE TO cedar_app
  USING (user_id = (SELECT app.user_id()));
