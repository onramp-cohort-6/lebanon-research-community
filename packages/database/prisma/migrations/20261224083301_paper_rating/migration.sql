SET lock_timeout = '5s';

-- CreateTable
CREATE TABLE "paper_rating" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "workspace_paper_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "stars" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "paper_rating_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "paper_rating_workspace_id_idx" ON "paper_rating"("workspace_id");

-- CreateIndex
CREATE INDEX "paper_rating_user_id_idx" ON "paper_rating"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "paper_rating_workspace_paper_id_user_id_key" ON "paper_rating"("workspace_paper_id", "user_id");

-- AddForeignKey
ALTER TABLE "paper_rating" ADD CONSTRAINT "paper_rating_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_rating" ADD CONSTRAINT "paper_rating_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_rating" ADD CONSTRAINT "paper_rating_workspace_paper_fkey" FOREIGN KEY ("workspace_id", "workspace_paper_id") REFERENCES "workspace_paper"("workspace_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (task-34)
ALTER TABLE "paper_rating"
  ADD CONSTRAINT "paper_rating_stars_check" CHECK ("stars" BETWEEN 1 AND 5);

-- Row-level security (docs/row-level-security.md): every member of the club in
-- scope reads its ratings (the average is computed from them); a member writes
-- only their own.
ALTER TABLE paper_rating ENABLE ROW LEVEL SECURITY;
ALTER TABLE paper_rating FORCE ROW LEVEL SECURITY;

CREATE POLICY paper_rating_select ON paper_rating FOR SELECT TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member()));
CREATE POLICY paper_rating_insert ON paper_rating FOR INSERT TO cedar_app
  WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member())
    AND user_id = (SELECT app.user_id()));
CREATE POLICY paper_rating_update ON paper_rating FOR UPDATE TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member())
    AND user_id = (SELECT app.user_id()))
  WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member())
    AND user_id = (SELECT app.user_id()));
CREATE POLICY paper_rating_delete ON paper_rating FOR DELETE TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member())
    AND user_id = (SELECT app.user_id()));
