-- CreateEnum
CREATE TYPE "organization_status" AS ENUM ('PENDING', 'ACTIVE', 'REJECTED', 'SUSPENDED');

-- DropForeignKey
ALTER TABLE "User" DROP CONSTRAINT "User_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "UserProfile" DROP CONSTRAINT "UserProfile_userId_fkey";

-- DropForeignKey
ALTER TABLE "private"."Session" DROP CONSTRAINT "Session_userId_fkey";

-- DropForeignKey
ALTER TABLE "private"."MagicLink" DROP CONSTRAINT "MagicLink_userId_fkey";

-- DropForeignKey
ALTER TABLE "Organization" DROP CONSTRAINT "Organization_createdById_fkey";

-- DropForeignKey
ALTER TABLE "Organization" DROP CONSTRAINT "Organization_approvedById_fkey";

-- DropTable
DROP TABLE "User";

-- DropTable
DROP TABLE "UserProfile";

-- DropTable
DROP TABLE "private"."Session";

-- DropTable
DROP TABLE "private"."MagicLink";

-- DropTable
DROP TABLE "Organization";

-- DropEnum
DROP TYPE "UserRole";

-- DropEnum
DROP TYPE "OrganizationStatus";

-- CreateTable
CREATE TABLE "user_account" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "is_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "is_platform_admin" BOOLEAN NOT NULL DEFAULT false,
    "onboarded_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "researcher_profile" (
    "user_id" UUID NOT NULL,
    "headline" TEXT,
    "bio" TEXT,
    "city" TEXT,
    "is_abroad" BOOLEAN NOT NULL DEFAULT false,
    "orcid" TEXT,
    "website_url" TEXT,
    "scholar_url" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "researcher_profile_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "private"."session" (
    "id" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "private"."magic_link" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "user_id" UUID,
    "token" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "magic_link_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "short_name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" "organization_status" NOT NULL DEFAULT 'PENDING',
    "description" TEXT,
    "website" TEXT,
    "city" TEXT,
    "parent_id" UUID,
    "depth" SMALLINT NOT NULL DEFAULT 0,
    "requested_by_id" UUID,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_unit" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "parent_id" UUID,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "short_name" TEXT,
    "depth" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "organization_unit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_admin" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "unit_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_admin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "affiliation" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "unit_id" UUID,
    "title" TEXT,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "affiliation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_account_email_key" ON "user_account"("email");

-- CreateIndex
CREATE INDEX "session_user_id_idx" ON "private"."session"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "magic_link_token_key" ON "private"."magic_link"("token");

-- CreateIndex
CREATE INDEX "magic_link_user_id_idx" ON "private"."magic_link"("user_id");

-- CreateIndex
CREATE INDEX "magic_link_email_idx" ON "private"."magic_link"("email");

-- CreateIndex
CREATE INDEX "organization_status_idx" ON "organization"("status");

-- CreateIndex
CREATE INDEX "organization_parent_id_idx" ON "organization"("parent_id");

-- CreateIndex
CREATE INDEX "organization_requested_by_id_idx" ON "organization"("requested_by_id");

-- CreateIndex
CREATE INDEX "organization_approved_by_id_idx" ON "organization"("approved_by_id");

-- CreateIndex
CREATE INDEX "organization_unit_organization_id_parent_id_idx" ON "organization_unit"("organization_id", "parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "organization_unit_id_organization_id_key" ON "organization_unit"("id", "organization_id");

-- CreateIndex
CREATE INDEX "organization_admin_user_id_idx" ON "organization_admin"("user_id");

-- CreateIndex
CREATE INDEX "organization_admin_organization_id_unit_id_idx" ON "organization_admin"("organization_id", "unit_id");

-- CreateIndex
CREATE INDEX "affiliation_organization_id_idx" ON "affiliation"("organization_id");

-- CreateIndex
CREATE INDEX "affiliation_unit_id_organization_id_idx" ON "affiliation"("unit_id", "organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "affiliation_user_id_organization_id_key" ON "affiliation"("user_id", "organization_id");

-- AddForeignKey
ALTER TABLE "researcher_profile" ADD CONSTRAINT "researcher_profile_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "private"."session" ADD CONSTRAINT "session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "private"."magic_link" ADD CONSTRAINT "magic_link_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization" ADD CONSTRAINT "organization_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization" ADD CONSTRAINT "organization_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "user_account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization" ADD CONSTRAINT "organization_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "user_account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_unit" ADD CONSTRAINT "organization_unit_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_unit" ADD CONSTRAINT "organization_unit_parent_fkey" FOREIGN KEY ("parent_id", "organization_id") REFERENCES "organization_unit"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_admin" ADD CONSTRAINT "organization_admin_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_admin" ADD CONSTRAINT "organization_admin_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_admin" ADD CONSTRAINT "organization_admin_unit_fkey" FOREIGN KEY ("unit_id", "organization_id") REFERENCES "organization_unit"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "affiliation" ADD CONSTRAINT "affiliation_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "affiliation" ADD CONSTRAINT "affiliation_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "affiliation" ADD CONSTRAINT "affiliation_unit_fkey" FOREIGN KEY ("unit_id", "organization_id") REFERENCES "organization_unit"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Raw SQL that Prisma cannot express (docs/DATABASE_DESIGN.md §10).
-- Appended to the generated migration; needs a reviewer's approval in the PR.
-- ---------------------------------------------------------------------------

-- Emails are lowercased at the API boundary; the unique key then makes them
-- unique regardless of case.
ALTER TABLE "user_account"
  ADD CONSTRAINT "user_account_email_lowercase_check" CHECK ("email" = lower("email"));

ALTER TABLE "private"."magic_link"
  ADD CONSTRAINT "magic_link_email_lowercase_check" CHECK ("email" = lower("email"));

ALTER TABLE "organization"
  ADD CONSTRAINT "organization_kind_check"
    CHECK ("kind" IN ('UNIVERSITY', 'COMPANY', 'RESEARCH_CENTRE', 'NGO', 'GOVERNMENT')),
  ADD CONSTRAINT "organization_depth_check" CHECK ("depth" BETWEEN 0 AND 2),
  ADD CONSTRAINT "organization_not_own_parent_check" CHECK ("parent_id" IS NULL OR "parent_id" <> "id");

ALTER TABLE "organization_unit"
  ADD CONSTRAINT "organization_unit_kind_check"
    CHECK ("kind" IN ('FACULTY', 'SCHOOL', 'DEPARTMENT', 'DIVISION', 'CENTRE', 'OTHER')),
  ADD CONSTRAINT "organization_unit_depth_check" CHECK ("depth" BETWEEN 0 AND 3),
  ADD CONSTRAINT "organization_unit_not_own_parent_check" CHECK ("parent_id" IS NULL OR "parent_id" <> "id");

-- Uniqueness that must treat NULL as a value is written as two partial unique
-- indexes, not NULLS NOT DISTINCT: Prisma ignores partial indexes when it
-- diffs, but would drop a NULLS NOT DISTINCT index in the next migration.

-- Sibling units have distinct names, top-level units (parent NULL) included
CREATE UNIQUE INDEX "organization_unit_top_name_key"
  ON "organization_unit" ("organization_id", "name") WHERE "parent_id" IS NULL;
CREATE UNIQUE INDEX "organization_unit_child_name_key"
  ON "organization_unit" ("organization_id", "parent_id", "name") WHERE "parent_id" IS NOT NULL;

-- One admin row per user and scope; a NULL unit means the whole organization
CREATE UNIQUE INDEX "organization_admin_whole_key"
  ON "organization_admin" ("organization_id", "user_id") WHERE "unit_id" IS NULL;
CREATE UNIQUE INDEX "organization_admin_unit_key"
  ON "organization_admin" ("organization_id", "user_id", "unit_id") WHERE "unit_id" IS NOT NULL;

-- One primary affiliation per user
CREATE UNIQUE INDEX "affiliation_one_primary_key"
  ON "affiliation" ("user_id") WHERE "is_primary";
