SET lock_timeout = '5s';

-- CreateTable
CREATE TABLE "paper_submission" (
    "id" UUID NOT NULL,
    "submitter_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CHECKING',
    "paper_id" UUID NOT NULL,
    "author_position" INTEGER,
    "refusal_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "paper_submission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "paper_authorship" (
    "paper_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "position" INTEGER,
    "source" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "paper_authorship_pkey" PRIMARY KEY ("paper_id","user_id")
);

-- CreateTable
CREATE TABLE "paper_review_item" (
    "id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "submission_id" UUID NOT NULL,
    "decision" TEXT,
    "note" TEXT,
    "decided_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ(3),

    CONSTRAINT "paper_review_item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "paper_submission_submitter_id_created_at_idx" ON "paper_submission"("submitter_id", "created_at");

-- CreateIndex
CREATE INDEX "paper_submission_paper_id_idx" ON "paper_submission"("paper_id");

-- CreateIndex
CREATE INDEX "paper_authorship_user_id_created_at_idx" ON "paper_authorship"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "paper_authorship_paper_id_position_key" ON "paper_authorship"("paper_id", "position");

-- CreateIndex
CREATE INDEX "paper_review_item_submission_id_idx" ON "paper_review_item"("submission_id");

-- CreateIndex
CREATE INDEX "paper_review_item_decided_by_id_idx" ON "paper_review_item"("decided_by_id");

-- AddForeignKey
ALTER TABLE "paper_submission" ADD CONSTRAINT "paper_submission_submitter_id_fkey" FOREIGN KEY ("submitter_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_submission" ADD CONSTRAINT "paper_submission_paper_id_fkey" FOREIGN KEY ("paper_id") REFERENCES "paper"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_authorship" ADD CONSTRAINT "paper_authorship_paper_id_fkey" FOREIGN KEY ("paper_id") REFERENCES "paper"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_authorship" ADD CONSTRAINT "paper_authorship_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_review_item" ADD CONSTRAINT "paper_review_item_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "paper_submission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_review_item" ADD CONSTRAINT "paper_review_item_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "user_account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (task-114): checks, partial indexes, row-level
-- security and the one function that decides. DATABASE_DESIGN.md section 12.
ALTER TABLE "paper_submission"
  ADD CONSTRAINT "paper_submission_kind_check" CHECK ("kind" IN ('IDENTIFIER')),
  ADD CONSTRAINT "paper_submission_status_check"
    CHECK ("status" IN ('CHECKING', 'IN_REVIEW', 'ACCEPTED', 'REFUSED')),
  ADD CONSTRAINT "paper_submission_position_check" CHECK ("author_position" >= 0),
  ADD CONSTRAINT "paper_submission_refusal_check"
    CHECK (("status" = 'REFUSED') = ("refusal_reason" IS NOT NULL));

ALTER TABLE "paper_authorship"
  ADD CONSTRAINT "paper_authorship_source_check" CHECK ("source" IN ('NAME', 'REVIEW')),
  ADD CONSTRAINT "paper_authorship_position_check" CHECK ("position" >= 0);

ALTER TABLE "paper_review_item"
  ADD CONSTRAINT "paper_review_item_reason_check" CHECK ("reason" IN ('AUTHOR_UNCLEAR')),
  ADD CONSTRAINT "paper_review_item_decision_check" CHECK ("decision" IN ('ACCEPTED', 'REFUSED')),
  ADD CONSTRAINT "paper_review_item_decided_check"
    CHECK (("decision" IS NULL) = ("decided_at" IS NULL)),
  ADD CONSTRAINT "paper_review_item_note_check"
    CHECK ("decision" IS DISTINCT FROM 'REFUSED' OR "note" IS NOT NULL);

-- A person has one live request per paper; a refused one can be sent again
CREATE UNIQUE INDEX "paper_submission_live_key"
  ON "paper_submission" ("submitter_id", "paper_id") WHERE "status" <> 'REFUSED';
CREATE UNIQUE INDEX "paper_review_item_open_key"
  ON "paper_review_item" ("submission_id") WHERE "decision" IS NULL;
-- The queue, oldest first
CREATE INDEX "paper_review_item_queue_idx"
  ON "paper_review_item" ("created_at", "id") WHERE "decision" IS NULL;

ALTER TABLE "notification"
  DROP CONSTRAINT "notification_kind_check",
  ADD CONSTRAINT "notification_kind_check"
    CHECK (kind IN ('CONNECTION_REQUEST', 'CONNECTION_ACCEPTED', 'JOIN_REQUEST',
      'JOIN_APPROVED', 'JOIN_REFUSED', 'ROLE_CHANGED', 'ACHIEVEMENT_VERIFIED',
      'ACHIEVEMENT_REJECTED', 'PAPER_ACCEPTED', 'PAPER_REFUSED'));

-- Whether the user the transaction acts for is a platform admin. user_account
-- has no row-level security, so this needs no SECURITY DEFINER.
CREATE FUNCTION app.is_platform_admin() RETURNS boolean LANGUAGE sql STABLE
  SET search_path = pg_catalog, public
  AS $$ SELECT EXISTS (SELECT 1 FROM public.user_account u
         WHERE u.id = app.user_id() AND u.is_platform_admin) $$;
REVOKE ALL ON FUNCTION app.is_platform_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.is_platform_admin() TO cedar_app;

ALTER TABLE "paper_submission" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "paper_submission" FORCE ROW LEVEL SECURITY;
ALTER TABLE "paper_authorship" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "paper_authorship" FORCE ROW LEVEL SECURITY;
ALTER TABLE "paper_review_item" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "paper_review_item" FORCE ROW LEVEL SECURITY;

-- No UPDATE policy on any of the three: only the functions change them, so
-- nobody can accept their own paper.
CREATE POLICY paper_submission_select ON paper_submission FOR SELECT TO cedar_app
  USING (submitter_id = (SELECT app.user_id()) OR (SELECT app.is_platform_admin()));
CREATE POLICY paper_submission_insert ON paper_submission FOR INSERT TO cedar_app
  WITH CHECK (submitter_id = (SELECT app.user_id()) AND status = 'CHECKING'
    AND author_position IS NULL);
CREATE POLICY paper_submission_delete ON paper_submission FOR DELETE TO cedar_app
  USING (submitter_id = (SELECT app.user_id()));

CREATE POLICY paper_authorship_select ON paper_authorship FOR SELECT TO cedar_app
  USING (true);
CREATE POLICY paper_authorship_delete ON paper_authorship FOR DELETE TO cedar_app
  USING (user_id = (SELECT app.user_id()));

CREATE POLICY paper_review_item_select ON paper_review_item FOR SELECT TO cedar_app
  USING ((SELECT app.is_platform_admin()));

-- One decision, by the platform admin the transaction acts for. Answers what
-- happened; only DONE changes anything:
--   NOT_FOUND, DECIDED (someone was first),
--   OWN (their own paper, or they have the author it is about),
--   NO_AUTHOR (p_position is not in the author list),
--   HELD (that author is another account's, and p_replaces does not name it).
-- Accepting with p_replaces moves the author: the other person's request
-- becomes REFUSED, and moved_from says who to tell.
-- Locks a submission before its queue entry and its authorship, as taking one
-- back does, so the two never wait for each other.
CREATE FUNCTION app.decide_paper_review(
  p_item uuid, p_accept boolean, p_position int, p_replaces uuid, p_reason text)
  RETURNS TABLE (outcome text, submission_id uuid, submitter_id uuid, paper_id uuid, moved_from uuid)
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, public
  AS $$
  #variable_conflict use_column
  DECLARE
    item public.paper_review_item;
    sub public.paper_submission;
    holder uuid;
  BEGIN
    IF NOT app.is_platform_admin() THEN
      RAISE EXCEPTION 'only a platform admin decides' USING ERRCODE = 'insufficient_privilege';
    END IF;
    SELECT s.* INTO sub FROM public.paper_submission s
     WHERE s.id = (SELECT i.submission_id FROM public.paper_review_item i WHERE i.id = p_item)
       FOR UPDATE;
    SELECT * INTO item FROM public.paper_review_item i WHERE i.id = p_item FOR UPDATE;
    IF NOT FOUND THEN
      RETURN QUERY SELECT 'NOT_FOUND', NULL::uuid, NULL::uuid, NULL::uuid, NULL::uuid; RETURN;
    END IF;
    IF item.decision IS NOT NULL THEN
      RETURN QUERY SELECT 'DECIDED', NULL::uuid, NULL::uuid, NULL::uuid, NULL::uuid; RETURN;
    END IF;
    -- One claim on a paper's authors at a time, here and in the name check
    PERFORM 1 FROM public.paper p WHERE p.id = sub.paper_id FOR NO KEY UPDATE;
    IF sub.submitter_id = app.user_id() OR EXISTS (
      SELECT 1 FROM public.paper_authorship a
       WHERE a.paper_id = sub.paper_id AND a.user_id = app.user_id()
         AND a.position IN (sub.author_position, p_position)) THEN
      RETURN QUERY SELECT 'OWN', NULL::uuid, NULL::uuid, NULL::uuid, NULL::uuid; RETURN;
    END IF;

    IF p_accept THEN
      IF p_position IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM public.paper_author a
                       WHERE a.paper_id = sub.paper_id AND a.position = p_position) THEN
          RETURN QUERY SELECT 'NO_AUTHOR', NULL::uuid, NULL::uuid, NULL::uuid, NULL::uuid; RETURN;
        END IF;
        SELECT a.user_id INTO holder FROM public.paper_authorship a
         WHERE a.paper_id = sub.paper_id AND a.position = p_position
           AND a.user_id <> sub.submitter_id;
        IF holder IS DISTINCT FROM p_replaces THEN
          RETURN QUERY SELECT 'HELD', NULL::uuid, NULL::uuid, NULL::uuid, NULL::uuid; RETURN;
        END IF;
        IF holder IS NOT NULL THEN
          UPDATE public.paper_submission s
             SET status = 'REFUSED', updated_at = now(),
                 refusal_reason = 'We checked this paper again: this author is someone else.'
           WHERE s.paper_id = sub.paper_id AND s.submitter_id = holder AND s.status = 'ACCEPTED';
          DELETE FROM public.paper_authorship a
           WHERE a.paper_id = sub.paper_id AND a.user_id = holder;
        END IF;
      END IF;
      INSERT INTO public.paper_authorship (paper_id, user_id, position, source)
      VALUES (sub.paper_id, sub.submitter_id, p_position, 'REVIEW');
    END IF;

    UPDATE public.paper_submission s
       SET status = CASE WHEN p_accept THEN 'ACCEPTED' ELSE 'REFUSED' END,
           author_position = CASE WHEN p_accept THEN p_position ELSE s.author_position END,
           refusal_reason = CASE WHEN p_accept THEN NULL ELSE p_reason END,
           updated_at = now()
     WHERE s.id = sub.id;
    UPDATE public.paper_review_item i
       SET decision = CASE WHEN p_accept THEN 'ACCEPTED' ELSE 'REFUSED' END,
           note = CASE WHEN p_accept THEN NULL ELSE p_reason END,
           decided_by_id = app.user_id(), decided_at = now()
     WHERE i.id = item.id;
    RETURN QUERY SELECT 'DONE', sub.id, sub.submitter_id, sub.paper_id, holder;
  END $$;
REVOKE ALL ON FUNCTION app.decide_paper_review(uuid, boolean, int, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.decide_paper_review(uuid, boolean, int, uuid, text) TO cedar_app;
