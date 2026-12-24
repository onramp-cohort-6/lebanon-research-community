SET lock_timeout = '5s';

-- CreateTable
CREATE TABLE "topic" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "topic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subtopic" (
    "id" UUID NOT NULL,
    "topic_id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "subtopic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "researcher_interest" (
    "user_id" UUID NOT NULL,
    "subtopic_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "researcher_interest_pkey" PRIMARY KEY ("user_id","subtopic_id")
);

-- CreateTable
CREATE TABLE "workspace_subtopic" (
    "workspace_id" UUID NOT NULL,
    "subtopic_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workspace_subtopic_pkey" PRIMARY KEY ("workspace_id","subtopic_id")
);

-- CreateTable
CREATE TABLE "paper_subtopic" (
    "paper_id" UUID NOT NULL,
    "subtopic_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "paper_subtopic_pkey" PRIMARY KEY ("paper_id","subtopic_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "topic_slug_key" ON "topic"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "topic_name_key" ON "topic"("name");

-- CreateIndex
CREATE UNIQUE INDEX "subtopic_slug_key" ON "subtopic"("slug");

-- CreateIndex
CREATE INDEX "subtopic_topic_id_idx" ON "subtopic"("topic_id");

-- CreateIndex
CREATE UNIQUE INDEX "subtopic_topic_id_name_key" ON "subtopic"("topic_id", "name");

-- CreateIndex
CREATE INDEX "researcher_interest_subtopic_id_idx" ON "researcher_interest"("subtopic_id");

-- CreateIndex
CREATE INDEX "workspace_subtopic_subtopic_id_idx" ON "workspace_subtopic"("subtopic_id");

-- CreateIndex
CREATE INDEX "paper_subtopic_subtopic_id_idx" ON "paper_subtopic"("subtopic_id");

-- AddForeignKey
ALTER TABLE "subtopic" ADD CONSTRAINT "subtopic_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "researcher_interest" ADD CONSTRAINT "researcher_interest_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "researcher_interest" ADD CONSTRAINT "researcher_interest_subtopic_id_fkey" FOREIGN KEY ("subtopic_id") REFERENCES "subtopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_subtopic" ADD CONSTRAINT "workspace_subtopic_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_subtopic" ADD CONSTRAINT "workspace_subtopic_subtopic_id_fkey" FOREIGN KEY ("subtopic_id") REFERENCES "subtopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_subtopic" ADD CONSTRAINT "paper_subtopic_paper_id_fkey" FOREIGN KEY ("paper_id") REFERENCES "paper"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_subtopic" ADD CONSTRAINT "paper_subtopic_subtopic_id_fkey" FOREIGN KEY ("subtopic_id") REFERENCES "subtopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (task-25)

ALTER TABLE topic ADD CONSTRAINT topic_slug_format_check
  CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE subtopic ADD CONSTRAINT subtopic_slug_format_check
  CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

-- workspace_subtopic is a tenant table. Its tags are public directory
-- information like membership (the club cards read them outside any scope);
-- only an ADMIN of the club in scope writes them. No UPDATE policy: tags are
-- replaced by deleting and inserting.
ALTER TABLE workspace_subtopic ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_subtopic FORCE ROW LEVEL SECURITY;

CREATE POLICY workspace_subtopic_select ON workspace_subtopic FOR SELECT TO cedar_app
  USING (true);
CREATE POLICY workspace_subtopic_insert ON workspace_subtopic FOR INSERT TO cedar_app
  WITH CHECK (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_admin()));
CREATE POLICY workspace_subtopic_delete ON workspace_subtopic FOR DELETE TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_admin()));
