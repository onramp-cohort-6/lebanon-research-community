SET lock_timeout = '5s';

-- CreateTable
CREATE TABLE "achievement" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "organization_id" UUID,
    "unit_id" UUID,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "year" SMALLINT NOT NULL,
    "proof_url" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SELF_REPORTED',
    "rejection_reason" TEXT,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "submitted_at" TIMESTAMPTZ(3),
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "achievement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" UUID NOT NULL,
    "actor_id" UUID,
    "workspace_id" UUID,
    "action" TEXT NOT NULL,
    "detail" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "achievement_organization_id_status_submitted_at_idx" ON "achievement"("organization_id", "status", "submitted_at");

-- CreateIndex
CREATE INDEX "achievement_user_id_idx" ON "achievement"("user_id");

-- CreateIndex
CREATE INDEX "achievement_reviewed_by_id_idx" ON "achievement"("reviewed_by_id");

-- CreateIndex
CREATE INDEX "achievement_unit_id_organization_id_idx" ON "achievement"("unit_id", "organization_id");

-- CreateIndex
CREATE INDEX "audit_log_actor_id_created_at_idx" ON "audit_log"("actor_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_log_workspace_id_created_at_idx" ON "audit_log"("workspace_id", "created_at");

-- AddForeignKey
ALTER TABLE "achievement" ADD CONSTRAINT "achievement_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "achievement" ADD CONSTRAINT "achievement_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "achievement" ADD CONSTRAINT "achievement_unit_fkey" FOREIGN KEY ("unit_id", "organization_id") REFERENCES "organization_unit"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "achievement" ADD CONSTRAINT "achievement_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "user_account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "user_account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (AGENTS.md: appended, needs a reviewer's
-- approval). Rules from PROJECT_CONTEXT.md section 4.2 and
-- docs/DATABASE_DESIGN.md sections 4, 7.1 and 8 (task-12).

ALTER TABLE "achievement"
  ADD CONSTRAINT "achievement_type_check"
    CHECK ("type" IN ('PUBLICATION', 'GRANT', 'AWARD', 'PATENT', 'CONFERENCE', 'DATASET')),
  ADD CONSTRAINT "achievement_status_check"
    CHECK ("status" IN ('SELF_REPORTED', 'PENDING', 'VERIFIED', 'REJECTED')),
  ADD CONSTRAINT "achievement_source_check"
    CHECK ("source" IN ('MANUAL', 'AI_EXTRACTED')),
  ADD CONSTRAINT "achievement_title_check"
    CHECK (char_length(btrim("title")) BETWEEN 3 AND 300),
  ADD CONSTRAINT "achievement_year_check"
    CHECK ("year" BETWEEN 1950 AND 2100),
  -- Postgres skips the composite unit key when organization_id is NULL, so a
  -- unit without its organization would otherwise go unchecked
  ADD CONSTRAINT "achievement_unit_needs_organization_check"
    CHECK ("unit_id" IS NULL OR "organization_id" IS NOT NULL),
  -- Only an entry that names an organization can be asked, and asking stamps it
  ADD CONSTRAINT "achievement_asked_check"
    CHECK ("status" = 'SELF_REPORTED' OR ("organization_id" IS NOT NULL AND "submitted_at" IS NOT NULL)),
  -- A decision carries its time; a rejection, and only a rejection, its reason
  ADD CONSTRAINT "achievement_reviewed_check"
    CHECK (("status" IN ('VERIFIED', 'REJECTED')) = ("reviewed_at" IS NOT NULL)),
  ADD CONSTRAINT "achievement_rejection_reason_check"
    CHECK (("status" = 'REJECTED') = ("rejection_reason" IS NOT NULL));

ALTER TABLE "audit_log"
  ADD CONSTRAINT "audit_log_action_check"
    CHECK ("action" ~ '^[A-Z]+(_[A-Z]+)*$');
