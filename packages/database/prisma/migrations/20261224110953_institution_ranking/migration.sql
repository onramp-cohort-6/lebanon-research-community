SET lock_timeout = '5s';

-- CreateTable
CREATE TABLE "institution_ranking" (
    "organization_id" UUID NOT NULL,
    "verified_count" INTEGER NOT NULL,
    "rank" INTEGER NOT NULL,
    "computed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "institution_ranking_pkey" PRIMARY KEY ("organization_id")
);

-- CreateIndex
CREATE INDEX "institution_ranking_rank_idx" ON "institution_ranking"("rank");

-- AddForeignKey
ALTER TABLE "institution_ranking" ADD CONSTRAINT "institution_ranking_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (task-35)
ALTER TABLE "institution_ranking"
  ADD CONSTRAINT "institution_ranking_verified_count_check"
    CHECK ("verified_count" > 0),
  ADD CONSTRAINT "institution_ranking_rank_check"
    CHECK ("rank" > 0);
