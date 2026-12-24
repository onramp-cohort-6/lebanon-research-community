SET lock_timeout = '5s';
-- CreateTable
CREATE TABLE "paper_read" (
    "workspace_id" UUID NOT NULL,
    "workspace_paper_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_read_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "paper_read_pkey" PRIMARY KEY ("workspace_id","workspace_paper_id","user_id")
);

-- CreateIndex
CREATE INDEX "paper_read_user_id_last_read_at_idx" ON "paper_read"("user_id", "last_read_at" DESC);

-- AddForeignKey
ALTER TABLE "paper_read" ADD CONSTRAINT "paper_read_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_read" ADD CONSTRAINT "paper_read_workspace_paper_fkey" FOREIGN KEY ("workspace_id", "workspace_paper_id") REFERENCES "workspace_paper"("workspace_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_read" ADD CONSTRAINT "paper_read_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (task-18)
-- The home page's "Recently verified" reads only verified entries, newest first
CREATE INDEX achievement_recently_verified_idx ON achievement (reviewed_at DESC) WHERE status = 'VERIFIED';

-- Row-level security (task-26, docs/row-level-security.md D11): what a member
-- reads is theirs only. Written in the club in scope; read in scope or, with
-- no scope, across the clubs they still belong to (GET /me/reading runs in
-- forUser). No DELETE policy: a row goes with its paper, club or user.
ALTER TABLE paper_read ENABLE ROW LEVEL SECURITY;
ALTER TABLE paper_read FORCE ROW LEVEL SECURITY;
CREATE POLICY paper_read_select ON paper_read FOR SELECT TO cedar_app
  USING (user_id = (SELECT app.user_id())
    AND workspace_id = COALESCE((SELECT app.workspace_id()), workspace_id)
    AND app.is_member_of(workspace_id));
CREATE POLICY paper_read_insert ON paper_read FOR INSERT TO cedar_app
  WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND user_id = (SELECT app.user_id()) AND (SELECT app.is_member()));
CREATE POLICY paper_read_update ON paper_read FOR UPDATE TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id()) AND user_id = (SELECT app.user_id()) AND (SELECT app.is_member()))
  WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND user_id = (SELECT app.user_id()) AND (SELECT app.is_member()));
