SET lock_timeout = '5s';

-- CreateTable
CREATE TABLE "join_request" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "message" TEXT,
    "status" TEXT NOT NULL,
    "decided_by_id" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "join_request_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "join_request_workspace_id_status_created_at_idx" ON "join_request"("workspace_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "join_request_user_id_idx" ON "join_request"("user_id");

-- CreateIndex
CREATE INDEX "join_request_decided_by_id_idx" ON "join_request"("decided_by_id");

-- AddForeignKey
ALTER TABLE "join_request" ADD CONSTRAINT "join_request_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "join_request" ADD CONSTRAINT "join_request_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "join_request" ADD CONSTRAINT "join_request_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "user_account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (AGENTS.md: appended, needs a reviewer's
-- approval). Rules for task-13.
ALTER TABLE "join_request"
  ADD CONSTRAINT "join_request_status_check"
    CHECK ("status" IN ('PENDING', 'APPROVED', 'REJECTED'));

-- One waiting request per person and club; decided rows may repeat
CREATE UNIQUE INDEX "join_request_one_pending_key"
  ON "join_request" ("workspace_id", "user_id")
  WHERE "status" = 'PENDING';
