SET lock_timeout = '5s';
-- CreateTable
CREATE TABLE "paper_chat" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "scope" TEXT NOT NULL,
    "workspace_paper_id" UUID,
    "title" TEXT NOT NULL,
    "memory" TEXT,
    "memory_through_message_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "paper_chat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_message" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "chat_id" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "points" JSONB,
    "grounded" BOOLEAN,
    "status" TEXT NOT NULL DEFAULT 'READY',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_citation" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "message_id" UUID NOT NULL,
    "workspace_paper_id" UUID NOT NULL,
    "chunk_id" UUID,
    "section_number" TEXT NOT NULL,
    "paragraph_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_citation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "paper_chat_mine_idx" ON "paper_chat"("workspace_id", "user_id", "workspace_paper_id", "updated_at" DESC);

-- CreateIndex
CREATE INDEX "paper_chat_user_id_idx" ON "paper_chat"("user_id");

-- CreateIndex
CREATE INDEX "paper_chat_workspace_paper_idx" ON "paper_chat"("workspace_id", "workspace_paper_id");

-- CreateIndex
CREATE UNIQUE INDEX "paper_chat_workspace_id_id_key" ON "paper_chat"("workspace_id", "id");

-- CreateIndex
CREATE INDEX "chat_message_chat_id_created_at_idx" ON "chat_message"("chat_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "chat_message_workspace_id_id_key" ON "chat_message"("workspace_id", "id");

-- CreateIndex
CREATE INDEX "chat_citation_message_id_idx" ON "chat_citation"("message_id");

-- CreateIndex
CREATE INDEX "chat_citation_workspace_paper_id_idx" ON "chat_citation"("workspace_paper_id");

-- CreateIndex
CREATE INDEX "chat_citation_chunk_id_idx" ON "chat_citation"("chunk_id");

-- AddForeignKey
ALTER TABLE "paper_chat" ADD CONSTRAINT "paper_chat_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_chat" ADD CONSTRAINT "paper_chat_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_chat" ADD CONSTRAINT "paper_chat_workspace_paper_fkey" FOREIGN KEY ("workspace_id", "workspace_paper_id") REFERENCES "workspace_paper"("workspace_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_message" ADD CONSTRAINT "chat_message_chat_fkey" FOREIGN KEY ("workspace_id", "chat_id") REFERENCES "paper_chat"("workspace_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_citation" ADD CONSTRAINT "chat_citation_message_fkey" FOREIGN KEY ("workspace_id", "message_id") REFERENCES "chat_message"("workspace_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_citation" ADD CONSTRAINT "chat_citation_workspace_paper_fkey" FOREIGN KEY ("workspace_id", "workspace_paper_id") REFERENCES "workspace_paper"("workspace_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_citation" ADD CONSTRAINT "chat_citation_chunk_id_fkey" FOREIGN KEY ("chunk_id") REFERENCES "paper_chunk"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (task-27)
ALTER TABLE "paper_chat"
  ADD CONSTRAINT "paper_chat_scope_check"
    CHECK ("scope" IN ('PAPER', 'LIBRARY')),
  -- A paper chat names its paper; a library chat does not
  ADD CONSTRAINT "paper_chat_scope_paper_check"
    CHECK (("scope" = 'PAPER') = ("workspace_paper_id" IS NOT NULL));
ALTER TABLE "chat_message"
  ADD CONSTRAINT "chat_message_role_check"
    CHECK ("role" IN ('USER', 'ASSISTANT')),
  ADD CONSTRAINT "chat_message_status_check"
    CHECK ("status" IN ('READY', 'FAILED'));

-- Row-level security (task-26, docs/row-level-security.md D5): a chat is its
-- author's only, and a member who left the club loses it. The messages and
-- citations carry user_id so each policy is a plain column check.
ALTER TABLE paper_chat ENABLE ROW LEVEL SECURITY;
ALTER TABLE paper_chat FORCE ROW LEVEL SECURITY;
CREATE POLICY paper_chat_author ON paper_chat FOR ALL TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id()) AND user_id = (SELECT app.user_id()) AND (SELECT app.is_member()))
  WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND user_id = (SELECT app.user_id()) AND (SELECT app.is_member()));

ALTER TABLE chat_message ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_message FORCE ROW LEVEL SECURITY;
CREATE POLICY chat_message_author ON chat_message FOR ALL TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id()) AND user_id = (SELECT app.user_id()) AND (SELECT app.is_member()))
  WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND user_id = (SELECT app.user_id()) AND (SELECT app.is_member()));

ALTER TABLE chat_citation ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_citation FORCE ROW LEVEL SECURITY;
CREATE POLICY chat_citation_author ON chat_citation FOR ALL TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id()) AND user_id = (SELECT app.user_id()) AND (SELECT app.is_member()))
  WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND user_id = (SELECT app.user_id()) AND (SELECT app.is_member()));
