SET lock_timeout = '5s';
-- AlterTable
ALTER TABLE "paper" ADD COLUMN     "citation_count" INTEGER,
ADD COLUMN     "search_text" tsvector,
ADD COLUMN     "takeaway" TEXT;

-- CreateIndex
CREATE INDEX "paper_search_text_idx" ON "paper" USING GIN ("search_text");

-- Raw SQL Prisma cannot express (task-50): search_text above, made again as a
-- generated column, so Postgres fills it for every paper, old and new, and it
-- can never disagree with the title and abstract. The title weighs more.
-- Dropping the column drops its index, so that is made again too. The index is
-- usable here, unlike on paper_chunk: the public catalog has no row-level
-- security.
ALTER TABLE "paper"
  DROP COLUMN "search_text",
  ADD COLUMN "search_text" tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english'::regconfig, "title"), 'A')
    || setweight(to_tsvector('english'::regconfig, "abstract"), 'C')
  ) STORED,
  ADD CONSTRAINT "paper_takeaway_check"
    CHECK (char_length(btrim("takeaway")) BETWEEN 1 AND 300),
  ADD CONSTRAINT "paper_citation_count_check" CHECK ("citation_count" >= 0);
CREATE INDEX "paper_search_text_idx" ON "paper" USING GIN ("search_text");
