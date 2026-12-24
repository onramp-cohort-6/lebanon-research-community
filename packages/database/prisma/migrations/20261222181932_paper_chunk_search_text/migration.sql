SET lock_timeout = '5s';
-- AlterTable
ALTER TABLE "paper_chunk" ADD COLUMN     "search_text" tsvector;

-- Raw SQL Prisma cannot express (task-24): the column above, made again as a
-- generated one, so Postgres fills it for every passage, old and new, and it
-- can never disagree with the text. Headings weigh a little more than text.
-- No GIN index: row-level security keeps the app's role from using one,
-- because @@ is not leakproof; a search reads its club's passages through
-- paper_chunk_workspace_id_idx (ARCHITECTURE.md, Dec 22).
ALTER TABLE "paper_chunk"
  DROP COLUMN "search_text",
  ADD COLUMN "search_text" tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english'::regconfig, coalesce("section_heading", '')), 'C')
    || setweight(to_tsvector('english'::regconfig, "text"), 'D')
  ) STORED;
