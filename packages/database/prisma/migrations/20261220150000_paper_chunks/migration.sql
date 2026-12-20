SET lock_timeout = '5s';
-- AlterTable
ALTER TABLE "workspace_paper" ADD COLUMN     "index_run_id" UUID,
ADD COLUMN     "index_source" TEXT,
ADD COLUMN     "indexed_chunks" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "reader_text" JSONB,
ADD COLUMN     "total_chunks" INTEGER;

-- CreateTable
CREATE TABLE "paper_chunk" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "workspace_paper_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "section_heading" TEXT,
    "first_paragraph_id" TEXT NOT NULL,
    "last_paragraph_id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "token_count" INTEGER NOT NULL,
    "embedding" vector(1536),
    "embedding_model" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "paper_chunk_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "paper_chunk_workspace_id_idx" ON "paper_chunk"("workspace_id");

-- CreateIndex
CREATE UNIQUE INDEX "paper_chunk_workspace_paper_id_position_key" ON "paper_chunk"("workspace_paper_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "workspace_paper_workspace_id_id_key" ON "workspace_paper"("workspace_id", "id");

-- AddForeignKey
ALTER TABLE "paper_chunk" ADD CONSTRAINT "paper_chunk_workspace_paper_fkey" FOREIGN KEY ("workspace_id", "workspace_paper_id") REFERENCES "workspace_paper"("workspace_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Raw SQL Prisma cannot express (task-20)
ALTER TABLE "workspace_paper"
  ADD CONSTRAINT "workspace_paper_index_source_check"
    CHECK ("index_source" IS NULL OR "index_source" IN ('PDF', 'ARXIV_PDF', 'ABSTRACT')),
  ADD CONSTRAINT "workspace_paper_index_progress_check"
    CHECK ("indexed_chunks" >= 0
      AND ("total_chunks" IS NULL OR "indexed_chunks" <= "total_chunks"));

ALTER TABLE "paper_chunk"
  ADD CONSTRAINT "paper_chunk_position_check" CHECK ("position" >= 0),
  ADD CONSTRAINT "paper_chunk_token_count_check" CHECK ("token_count" > 0);

-- Search by meaning (task-21) ranks a workspace's chunks by cosine distance;
-- HNSW needs no training data, so it works from the first chunk. Partial, so
-- Prisma leaves it out of migrate diff (it cannot express HNSW); a search
-- query uses it only with WHERE "embedding" IS NOT NULL.
CREATE INDEX "paper_chunk_embedding_idx" ON "paper_chunk"
  USING hnsw ("embedding" vector_cosine_ops) WHERE "embedding" IS NOT NULL;

-- Indexing is metered like every model call (AiService): one more feature
-- name, the same values as packages/contracts/src/ai/ai-feature.schema.ts
ALTER TABLE "ai_run" DROP CONSTRAINT "ai_run_feature_check";
ALTER TABLE "ai_run"
  ADD CONSTRAINT "ai_run_feature_check"
    CHECK ("feature" IN ('PAPER_SUMMARY', 'PAPER_QUESTION', 'LIBRARY_QUESTION',
      'SEMANTIC_SEARCH', 'DIGEST', 'POST_ASSIST', 'SESSION_PREP',
      'ACHIEVEMENT_EXTRACT', 'PAPER_INDEX'));

-- Row-level security (task-26, docs/row-level-security.md): a chunk is its
-- club's, like workspace_paper; read and written only by a member in scope
ALTER TABLE paper_chunk ENABLE ROW LEVEL SECURITY;
ALTER TABLE paper_chunk FORCE ROW LEVEL SECURITY;
CREATE POLICY paper_chunk_all ON paper_chunk FOR ALL TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member()))
  WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_member()));
