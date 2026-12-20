SET lock_timeout = '5s';

-- AlterTable
ALTER TABLE "workspace" ADD COLUMN     "activity_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "activity_sum" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "clarity_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "clarity_sum" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "mentorship_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "mentorship_sum" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "club_rating" (
    "workspace_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "stars" INTEGER NOT NULL,
    "clarity" INTEGER,
    "activity" INTEGER,
    "mentorship" INTEGER,
    "review" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "club_rating_pkey" PRIMARY KEY ("workspace_id","user_id")
);

-- CreateIndex
CREATE INDEX "club_rating_user_id_idx" ON "club_rating"("user_id");

-- AddForeignKey
ALTER TABLE "club_rating" ADD CONSTRAINT "club_rating_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "club_rating" ADD CONSTRAINT "club_rating_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (task-16)
ALTER TABLE "club_rating"
  ADD CONSTRAINT "club_rating_stars_check"
    CHECK ("stars" BETWEEN 1 AND 5),
  ADD CONSTRAINT "club_rating_clarity_check"
    CHECK ("clarity" IS NULL OR "clarity" BETWEEN 1 AND 5),
  ADD CONSTRAINT "club_rating_activity_check"
    CHECK ("activity" IS NULL OR "activity" BETWEEN 1 AND 5),
  ADD CONSTRAINT "club_rating_mentorship_check"
    CHECK ("mentorship" IS NULL OR "mentorship" BETWEEN 1 AND 5),
  ADD CONSTRAINT "club_rating_review_check"
    CHECK ("review" IS NULL OR char_length("review") <= 1000);

-- A sub-score's sum stays between 1 and 5 per rating that gave it
ALTER TABLE "workspace"
  ADD CONSTRAINT "workspace_sub_scores_check"
    CHECK (
      "clarity_count" >= 0
      AND "clarity_sum" BETWEEN "clarity_count" AND 5 * "clarity_count"
      AND "activity_count" >= 0
      AND "activity_sum" BETWEEN "activity_count" AND 5 * "activity_count"
      AND "mentorship_count" >= 0
      AND "mentorship_sum" BETWEEN "mentorship_count" AND 5 * "mentorship_count"
    );
