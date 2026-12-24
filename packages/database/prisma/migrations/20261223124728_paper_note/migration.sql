SET lock_timeout = '5s';
-- CreateTable
CREATE TABLE "paper_note" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "workspace_paper_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "parent_id" UUID,
    "visibility" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "paragraph_id" TEXT,
    "pinned_at" TIMESTAMPTZ(3),
    "edited_at" TIMESTAMPTZ(3),
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "paper_note_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "paper_note_paper_created_at_idx" ON "paper_note"("workspace_id", "workspace_paper_id", "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "paper_note_parent_idx" ON "paper_note"("workspace_id", "workspace_paper_id", "parent_id");

-- CreateIndex
CREATE INDEX "paper_note_user_id_idx" ON "paper_note"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "paper_note_workspace_id_workspace_paper_id_id_key" ON "paper_note"("workspace_id", "workspace_paper_id", "id");

-- AddForeignKey
ALTER TABLE "paper_note" ADD CONSTRAINT "paper_note_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_note" ADD CONSTRAINT "paper_note_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_note" ADD CONSTRAINT "paper_note_workspace_paper_fkey" FOREIGN KEY ("workspace_id", "workspace_paper_id") REFERENCES "workspace_paper"("workspace_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_note" ADD CONSTRAINT "paper_note_parent_fkey" FOREIGN KEY ("workspace_id", "workspace_paper_id", "parent_id") REFERENCES "paper_note"("workspace_id", "workspace_paper_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (task-31)
ALTER TABLE "paper_note" ADD CONSTRAINT "paper_note_visibility_check"
  CHECK ("visibility" IN ('PRIVATE', 'WORKSPACE'));
-- Deleting blanks the words: they are gone, only the row stays for its replies
ALTER TABLE "paper_note" ADD CONSTRAINT "paper_note_body_check"
  CHECK (CASE WHEN "deleted_at" IS NULL THEN char_length("body") BETWEEN 1 AND 5000 ELSE "body" = '' END);
-- Only a shared top-level note that is not deleted can be the pinned critique
ALTER TABLE "paper_note" ADD CONSTRAINT "paper_note_pinned_check"
  CHECK ("pinned_at" IS NULL OR ("visibility" = 'WORKSPACE' AND "parent_id" IS NULL AND "deleted_at" IS NULL));
-- One pinned critique per paper
CREATE UNIQUE INDEX "paper_note_one_pinned_key"
  ON "paper_note" ("workspace_id", "workspace_paper_id") WHERE "pinned_at" IS NOT NULL;

-- Whether the user in scope is a MODERATOR or ADMIN of the workspace in scope
-- (SECURITY DEFINER for the reasons app.is_member() is)
CREATE FUNCTION app.is_moderator() RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public
  AS $$ SELECT EXISTS (SELECT 1 FROM public.membership m
         WHERE m.workspace_id = app.workspace_id() AND m.user_id = app.user_id()
           AND m.role IN ('MODERATOR', 'ADMIN')) $$;
REVOKE ALL ON FUNCTION app.is_moderator() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.is_moderator() TO cedar_app;

-- Row-level security (docs/row-level-security.md): a member reads the club's
-- shared notes and their own private ones, writes in their own name, and
-- changes their own; a moderator also changes a shared note (to delete or pin
-- it). There is no DELETE policy: the app blanks a note and never removes the
-- row; a removed paper, club or account still cascades.
ALTER TABLE paper_note ENABLE ROW LEVEL SECURITY;
ALTER TABLE paper_note FORCE ROW LEVEL SECURITY;
CREATE POLICY paper_note_read ON paper_note FOR SELECT TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member())
    AND (visibility = 'WORKSPACE' OR user_id = (SELECT app.user_id())));
CREATE POLICY paper_note_write ON paper_note FOR INSERT TO cedar_app
  WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member())
    AND user_id = (SELECT app.user_id()));
CREATE POLICY paper_note_change ON paper_note FOR UPDATE TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member())
    AND (user_id = (SELECT app.user_id())
      OR (visibility = 'WORKSPACE' AND (SELECT app.is_moderator()))))
  WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member())
    AND (user_id = (SELECT app.user_id())
      OR (visibility = 'WORKSPACE' AND (SELECT app.is_moderator()))));
