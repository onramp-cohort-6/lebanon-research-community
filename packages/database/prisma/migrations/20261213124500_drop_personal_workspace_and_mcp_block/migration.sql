SET lock_timeout = '5s';

-- DropForeignKey
ALTER TABLE "workspace" DROP CONSTRAINT "workspace_personal_user_id_fkey";

-- DropIndex
DROP INDEX "workspace_personal_user_id_key";

-- AlterTable
ALTER TABLE "workspace" DROP COLUMN "external_ai_blocked",
DROP COLUMN "personal_user_id";


-- Raw SQL Prisma cannot express (AGENTS.md: appended, needs a reviewer's
-- approval). Task-63, Chris's ERD audit: no personal workspace (a user's own
-- papers are reading lists, task-33) and MCP cut from scope.
-- Dropping personal_user_id above also dropped workspace_personal_user_check.
-- Remove the personal workspaces created before this migration (their
-- memberships go with them, ON DELETE CASCADE), then the rules that named them.
DELETE FROM "workspace" WHERE "kind" = 'PERSONAL';

ALTER TABLE "workspace"
  DROP CONSTRAINT "workspace_personal_closed_check",
  DROP CONSTRAINT "workspace_kind_check",
  ADD CONSTRAINT "workspace_kind_check"
    CHECK ("kind" IN ('CLUB', 'LAB'));
