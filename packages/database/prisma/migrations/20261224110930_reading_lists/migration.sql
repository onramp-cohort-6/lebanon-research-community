SET lock_timeout = '5s';

-- CreateTable
CREATE TABLE "collection" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "collection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "collection_paper" (
    "user_id" UUID NOT NULL,
    "collection_id" UUID NOT NULL,
    "paper_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "added_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "collection_paper_pkey" PRIMARY KEY ("collection_id","paper_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "collection_user_id_id_key" ON "collection"("user_id", "id");

-- CreateIndex
CREATE INDEX "collection_paper_user_id_idx" ON "collection_paper"("user_id");

-- CreateIndex
CREATE INDEX "collection_paper_paper_id_idx" ON "collection_paper"("paper_id");

-- CreateIndex
CREATE INDEX "collection_paper_collection_id_position_idx" ON "collection_paper"("collection_id", "position");

-- AddForeignKey
ALTER TABLE "collection" ADD CONSTRAINT "collection_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collection_paper" ADD CONSTRAINT "collection_paper_collection_fkey" FOREIGN KEY ("user_id", "collection_id") REFERENCES "collection"("user_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collection_paper" ADD CONSTRAINT "collection_paper_paper_id_fkey" FOREIGN KEY ("paper_id") REFERENCES "paper"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (task-33): CHECKs, the one-default-list index
-- and row-level security. A reading list and its rows are their owner's only.
ALTER TABLE "collection"
  ADD CONSTRAINT "collection_name_check"
    CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  ADD CONSTRAINT "collection_description_check"
    CHECK (char_length(description) <= 300);

CREATE UNIQUE INDEX "collection_one_default_per_user" ON "collection" (user_id)
  WHERE is_default;

ALTER TABLE "collection" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "collection" FORCE ROW LEVEL SECURITY;
CREATE POLICY collection_own ON "collection" FOR ALL TO cedar_app
  USING (user_id = (SELECT app.user_id()))
  WITH CHECK (user_id = (SELECT app.user_id()));

ALTER TABLE "collection_paper" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "collection_paper" FORCE ROW LEVEL SECURITY;
CREATE POLICY collection_paper_own ON "collection_paper" FOR ALL TO cedar_app
  USING (user_id = (SELECT app.user_id()))
  WITH CHECK (user_id = (SELECT app.user_id()));
