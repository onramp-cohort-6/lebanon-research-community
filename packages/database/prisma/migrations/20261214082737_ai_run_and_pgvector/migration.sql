SET lock_timeout = '5s';

-- CreateEnum
CREATE TYPE "ai_run_status" AS ENUM ('OK', 'ERROR', 'RATE_LIMITED', 'REFUSED');

-- CreateTable
CREATE TABLE "ai_run" (
    "id" UUID NOT NULL,
    "feature" TEXT NOT NULL,
    "user_id" UUID,
    "workspace_id" UUID,
    "model" TEXT NOT NULL,
    "prompt_version" TEXT NOT NULL,
    "input_tokens" INTEGER NOT NULL,
    "output_tokens" INTEGER NOT NULL,
    "cost_micros" BIGINT NOT NULL,
    "latency_ms" INTEGER NOT NULL,
    "status" "ai_run_status" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_run_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_run_workspace_id_created_at_idx" ON "ai_run"("workspace_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_run_user_id_created_at_idx" ON "ai_run"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_run_feature_created_at_idx" ON "ai_run"("feature", "created_at");

-- AddForeignKey
ALTER TABLE "ai_run" ADD CONSTRAINT "ai_run_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_run" ADD CONSTRAINT "ai_run_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (AGENTS.md: appended, needs a reviewer's
-- approval). task-7, docs/DATABASE_DESIGN.md sections 1, 2 and 6.

-- pgvector, for paper embeddings (vector(1536) columns come with task-20).
-- The pgvector/pgvector:pg18 image ships it; managed Postgres offers it.
CREATE EXTENSION IF NOT EXISTS vector;

ALTER TABLE "ai_run"
  -- Same values as packages/contracts/src/ai/ai-feature.schema.ts
  ADD CONSTRAINT "ai_run_feature_check"
    CHECK ("feature" IN ('PAPER_SUMMARY', 'PAPER_QUESTION', 'LIBRARY_QUESTION',
      'SEMANTIC_SEARCH', 'DIGEST', 'POST_ASSIST', 'SESSION_PREP',
      'ACHIEVEMENT_EXTRACT')),
  ADD CONSTRAINT "ai_run_counts_check"
    CHECK ("input_tokens" >= 0 AND "output_tokens" >= 0
      AND "cost_micros" >= 0 AND "latency_ms" >= 0);
