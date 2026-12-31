SET lock_timeout = '5s';

-- CreateTable
CREATE TABLE "saved_post" (
    "user_id" UUID NOT NULL,
    "post_id" UUID NOT NULL,
    "saved_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_post_pkey" PRIMARY KEY ("user_id","post_id")
);

-- CreateIndex
CREATE INDEX "saved_post_user_saved_at_idx" ON "saved_post"("user_id", "saved_at" DESC, "post_id" DESC);

-- CreateIndex
CREATE INDEX "saved_post_post_id_idx" ON "saved_post"("post_id");

-- AddForeignKey
ALTER TABLE "saved_post" ADD CONSTRAINT "saved_post_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_post" ADD CONSTRAINT "saved_post_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-level security (task-108), docs/row-level-security.md D15: what you saved
-- is yours alone, and you can save only a post you can read. The saved row
-- outlives leaving the club, so it can still be removed; the post itself stays
-- hidden by post's own policy.
ALTER TABLE saved_post ENABLE ROW LEVEL SECURITY;
ALTER TABLE saved_post FORCE ROW LEVEL SECURITY;
CREATE POLICY saved_post_read ON saved_post FOR SELECT TO cedar_app
  USING (user_id = (SELECT app.user_id()));
CREATE POLICY saved_post_write ON saved_post FOR INSERT TO cedar_app
  WITH CHECK (user_id = (SELECT app.user_id())
    AND EXISTS (SELECT 1 FROM public.post p WHERE p.id = post_id));
CREATE POLICY saved_post_delete ON saved_post FOR DELETE TO cedar_app
  USING (user_id = (SELECT app.user_id()));
