SET lock_timeout = '5s';

-- AlterTable
ALTER TABLE "workspace" ADD COLUMN     "paper_add_policy" TEXT NOT NULL DEFAULT 'MODERATORS';

-- Raw SQL Prisma cannot express (task-117)
ALTER TABLE "workspace"
  ADD CONSTRAINT "workspace_paper_add_policy_check"
    CHECK ("paper_add_policy" IN ('MODERATORS', 'MEMBERS'));
