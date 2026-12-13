SET lock_timeout = '5s';

-- CreateEnum
CREATE TYPE "membership_role" AS ENUM ('ADMIN', 'MODERATOR', 'MEMBER');

-- CreateTable
CREATE TABLE "workspace" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "join_policy" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "cadence" TEXT NOT NULL DEFAULT '',
    "city" TEXT,
    "founder_id" UUID,
    "personal_user_id" UUID,
    "organization_id" UUID,
    "unit_id" UUID,
    "ai_monthly_limit" INTEGER NOT NULL DEFAULT 1000,
    "external_ai_blocked" BOOLEAN NOT NULL DEFAULT false,
    "rating_count" INTEGER NOT NULL DEFAULT 0,
    "rating_sum" INTEGER NOT NULL DEFAULT 0,
    "rank_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "workspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membership" (
    "workspace_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "membership_role" NOT NULL DEFAULT 'MEMBER',
    "joined_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "membership_pkey" PRIMARY KEY ("workspace_id","user_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "workspace_slug_key" ON "workspace"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "workspace_personal_user_id_key" ON "workspace"("personal_user_id");

-- CreateIndex
CREATE INDEX "workspace_kind_rank_score_idx" ON "workspace"("kind", "rank_score" DESC);

-- CreateIndex
CREATE INDEX "workspace_founder_id_idx" ON "workspace"("founder_id");

-- CreateIndex
CREATE INDEX "workspace_organization_id_idx" ON "workspace"("organization_id");

-- CreateIndex
CREATE INDEX "workspace_unit_id_organization_id_idx" ON "workspace"("unit_id", "organization_id");

-- CreateIndex
CREATE INDEX "membership_user_id_idx" ON "membership"("user_id");

-- AddForeignKey
ALTER TABLE "workspace" ADD CONSTRAINT "workspace_founder_id_fkey" FOREIGN KEY ("founder_id") REFERENCES "user_account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace" ADD CONSTRAINT "workspace_personal_user_id_fkey" FOREIGN KEY ("personal_user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace" ADD CONSTRAINT "workspace_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace" ADD CONSTRAINT "workspace_unit_fkey" FOREIGN KEY ("unit_id", "organization_id") REFERENCES "organization_unit"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership" ADD CONSTRAINT "membership_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership" ADD CONSTRAINT "membership_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (AGENTS.md: appended, needs a reviewer's
-- approval). Rules from PROJECT_CONTEXT.md sections 2 and 6 and
-- docs/DATABASE_DESIGN.md sections 7.2, 8 and 10.

ALTER TABLE "workspace"
  ADD CONSTRAINT "workspace_kind_check"
    CHECK ("kind" IN ('CLUB', 'LAB', 'PERSONAL')),
  ADD CONSTRAINT "workspace_join_policy_check"
    CHECK ("join_policy" IN ('OPEN', 'APPROVAL_REQUIRED', 'INVITE_ONLY')),
  -- A lab belongs to an organization
  ADD CONSTRAINT "workspace_lab_needs_organization_check"
    CHECK ("kind" <> 'LAB' OR "organization_id" IS NOT NULL),
  -- Postgres skips the composite unit key when organization_id is NULL, so a
  -- unit without its organization would otherwise go unchecked
  ADD CONSTRAINT "workspace_unit_needs_organization_check"
    CHECK ("unit_id" IS NULL OR "organization_id" IS NOT NULL),
  -- A personal workspace belongs to exactly one user; the unique key on
  -- personal_user_id makes it one per user, and deleting the account deletes it
  ADD CONSTRAINT "workspace_personal_user_check"
    CHECK (("kind" = 'PERSONAL') = ("personal_user_id" IS NOT NULL)),
  -- Nobody joins a personal workspace, and no institution owns one
  ADD CONSTRAINT "workspace_personal_closed_check"
    CHECK ("kind" <> 'PERSONAL' OR ("organization_id" IS NULL AND "join_policy" = 'INVITE_ONLY')),
  ADD CONSTRAINT "workspace_slug_format_check"
    CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length("slug") <= 80),
  ADD CONSTRAINT "workspace_name_check"
    CHECK (char_length(btrim("name")) BETWEEN 1 AND 120),
  ADD CONSTRAINT "workspace_ai_monthly_limit_check"
    CHECK ("ai_monthly_limit" >= 0),
  -- Every rating is 1 to 5 stars, so the sum sits between count and 5 x count
  ADD CONSTRAINT "workspace_rating_counters_check"
    CHECK ("rating_count" >= 0 AND "rating_sum" BETWEEN "rating_count" AND 5 * "rating_count"),
  ADD CONSTRAINT "workspace_rank_score_check"
    CHECK ("rank_score" BETWEEN 0 AND 5);
