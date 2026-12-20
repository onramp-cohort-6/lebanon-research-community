SET lock_timeout = '5s';

-- CreateTable
CREATE TABLE "club_session" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "host_id" UUID,
    "title" TEXT NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "location" TEXT,
    "meeting_url" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "club_session_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "club_session_workspace_id_starts_at_idx" ON "club_session"("workspace_id", "starts_at");

-- CreateIndex
CREATE INDEX "club_session_host_id_idx" ON "club_session"("host_id");

-- AddForeignKey
ALTER TABLE "club_session" ADD CONSTRAINT "club_session_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "club_session" ADD CONSTRAINT "club_session_host_id_fkey" FOREIGN KEY ("host_id") REFERENCES "user_account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (AGENTS.md: appended, needs a reviewer's
-- approval). Rules from PROJECT_CONTEXT.md 4.3 (task-32).
ALTER TABLE "club_session"
  ADD CONSTRAINT "club_session_title_check"
    CHECK (char_length("title") BETWEEN 3 AND 200),
  -- Members must know where to go
  ADD CONSTRAINT "club_session_place_check"
    CHECK ("location" IS NOT NULL OR "meeting_url" IS NOT NULL),
  -- The link is shown as one members click: never javascript: or data:
  ADD CONSTRAINT "club_session_meeting_url_check"
    CHECK ("meeting_url" ~* '^https?://');
