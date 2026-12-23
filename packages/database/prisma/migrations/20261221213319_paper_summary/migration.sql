SET lock_timeout = '5s';
-- CreateTable
CREATE TABLE "paper_summary" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "workspace_paper_id" UUID NOT NULL,
    "mode" TEXT NOT NULL,
    "prompt_version" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'GENERATING',
    "blocks" JSONB,
    "failure_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "paper_summary_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "paper_summary_workspace_id_idx" ON "paper_summary"("workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "paper_summary_cache_key" ON "paper_summary"("workspace_paper_id", "mode", "prompt_version", "model");

-- AddForeignKey
ALTER TABLE "paper_summary" ADD CONSTRAINT "paper_summary_workspace_paper_fkey" FOREIGN KEY ("workspace_id", "workspace_paper_id") REFERENCES "workspace_paper"("workspace_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Raw SQL Prisma cannot express (task-22)
ALTER TABLE "paper_summary"
  ADD CONSTRAINT "paper_summary_mode_check"
    CHECK ("mode" IN ('SUMMARY', 'PLAIN_ENGLISH', 'TECHNICAL', 'GAPS')),
  ADD CONSTRAINT "paper_summary_status_check"
    CHECK ("status" IN ('GENERATING', 'READY', 'FAILED')),
  -- A READY row has its answer
  ADD CONSTRAINT "paper_summary_ready_blocks_check"
    CHECK ("status" <> 'READY' OR "blocks" IS NOT NULL);

-- Row-level security (task-26, docs/row-level-security.md D5): a summary is its
-- club's, like workspace_paper; read and written only by a member in scope
ALTER TABLE paper_summary ENABLE ROW LEVEL SECURITY;
ALTER TABLE paper_summary FORCE ROW LEVEL SECURITY;
CREATE POLICY paper_summary_member ON paper_summary FOR ALL TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member()))
  WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member()));
