SET lock_timeout = '5s';

-- AlterTable
ALTER TABLE "stored_file" ADD COLUMN     "workspace_id" UUID;

-- CreateTable
CREATE TABLE "paper" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "abstract" TEXT NOT NULL DEFAULT '',
    "venue" TEXT,
    "year" INTEGER,
    "doi" TEXT,
    "arxiv_id" TEXT,
    "lookup_status" TEXT NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "paper_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "paper_author" (
    "paper_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "paper_author_pkey" PRIMARY KEY ("paper_id","position")
);

-- CreateTable
CREATE TABLE "workspace_paper" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "paper_id" UUID,
    "pdf_file_id" UUID,
    "title" TEXT,
    "index_status" TEXT NOT NULL DEFAULT 'QUEUED',
    "index_failure_reason" TEXT,
    "added_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "workspace_paper_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "paper_doi_key" ON "paper"("doi");

-- CreateIndex
CREATE UNIQUE INDEX "paper_arxiv_id_key" ON "paper"("arxiv_id");

-- CreateIndex
CREATE INDEX "workspace_paper_workspace_id_created_at_idx" ON "workspace_paper"("workspace_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "workspace_paper_paper_id_idx" ON "workspace_paper"("paper_id");

-- CreateIndex
CREATE INDEX "workspace_paper_added_by_id_idx" ON "workspace_paper"("added_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "workspace_paper_workspace_id_paper_id_key" ON "workspace_paper"("workspace_id", "paper_id");

-- CreateIndex
CREATE UNIQUE INDEX "workspace_paper_workspace_id_pdf_file_id_key" ON "workspace_paper"("workspace_id", "pdf_file_id");

-- CreateIndex
CREATE UNIQUE INDEX "stored_file_workspace_id_id_key" ON "stored_file"("workspace_id", "id");

-- AddForeignKey
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_author" ADD CONSTRAINT "paper_author_paper_id_fkey" FOREIGN KEY ("paper_id") REFERENCES "paper"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_paper" ADD CONSTRAINT "workspace_paper_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_paper" ADD CONSTRAINT "workspace_paper_paper_id_fkey" FOREIGN KEY ("paper_id") REFERENCES "paper"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_paper" ADD CONSTRAINT "workspace_paper_pdf_file_fkey" FOREIGN KEY ("workspace_id", "pdf_file_id") REFERENCES "stored_file"("workspace_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_paper" ADD CONSTRAINT "workspace_paper_added_by_id_fkey" FOREIGN KEY ("added_by_id") REFERENCES "user_account"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Raw SQL Prisma cannot express (AGENTS.md: appended, needs a reviewer's
-- approval). Rules from PROJECT_CONTEXT.md 4.5 and docs/schema-review.md
-- section 10 (task-17).
ALTER TABLE "paper"
  ADD CONSTRAINT "paper_title_check"
    CHECK (char_length("title") BETWEEN 1 AND 500),
  -- One row per DOI or arXiv id: stored lower-cased and without a version
  ADD CONSTRAINT "paper_doi_check" CHECK ("doi" = lower("doi")),
  ADD CONSTRAINT "paper_arxiv_id_check" CHECK ("arxiv_id" !~ 'v[0-9]+$'),
  -- The catalog only holds published papers; a PDF alone is a draft
  ADD CONSTRAINT "paper_identifier_check"
    CHECK ("doi" IS NOT NULL OR "arxiv_id" IS NOT NULL),
  ADD CONSTRAINT "paper_lookup_status_check"
    CHECK ("lookup_status" IN ('PENDING', 'FOUND', 'NOT_FOUND', 'FAILED'));

ALTER TABLE "paper_author"
  ADD CONSTRAINT "paper_author_position_check" CHECK ("position" >= 0);

ALTER TABLE "workspace_paper"
  ADD CONSTRAINT "workspace_paper_index_status_check"
    CHECK ("index_status" IN ('QUEUED', 'INDEXING', 'INDEXED', 'FAILED')),
  -- A published paper or a draft PDF, never neither
  ADD CONSTRAINT "workspace_paper_source_check"
    CHECK ("paper_id" IS NOT NULL OR "pdf_file_id" IS NOT NULL),
  -- Only a draft keeps its own title; a published one shows the catalog's
  ADD CONSTRAINT "workspace_paper_title_check"
    CHECK ("paper_id" IS NULL OR "title" IS NULL);

-- PDFs uploaded before a paper PDF belonged to a workspace (dev data only)
DELETE FROM "stored_file" WHERE "purpose" = 'PAPER_PDF' AND "workspace_id" IS NULL;

-- A paper PDF belongs to one workspace; no other file belongs to any
ALTER TABLE "stored_file"
  ADD CONSTRAINT "stored_file_workspace_check"
    CHECK (("purpose" = 'PAPER_PDF') = ("workspace_id" IS NOT NULL));
