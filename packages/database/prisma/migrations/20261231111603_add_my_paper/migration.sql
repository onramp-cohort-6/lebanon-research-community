SET lock_timeout = '5s';

-- AlterTable
ALTER TABLE "paper" ADD COLUMN     "type" TEXT,
ADD COLUMN     "type_checked_at" TIMESTAMPTZ(3);

-- Raw SQL Prisma cannot express (task-115). DATABASE_DESIGN.md section 12.
ALTER TABLE "paper" ADD CONSTRAINT "paper_type_check"
  CHECK ("type" IN ('PUBLISHED_PAPER', 'PREPRINT', 'REPORT', 'THESIS', 'OTHER'));

-- Found papers whose record was never asked what they are, for the sweep
CREATE INDEX "paper_type_pending_idx" ON "paper" ("id")
  WHERE "type" IS NULL AND "type_checked_at" IS NULL AND "lookup_status" = 'FOUND';

-- Checks still waiting, for the sweep
CREATE INDEX "paper_submission_checking_idx" ON "paper_submission" ("created_at")
  WHERE "status" = 'CHECKING';

-- Writes what the background check found, once: null when the submission is
-- gone or no longer CHECKING. p_result:
--   SAME: exactly one author has the submitter's name. Accepted, unless that
--         author is already someone's: then a person decides.
--   UNCLEAR: a person decides; p_position is the closest author or null.
--   REFUSED: with p_reason.
-- Runs for the submitter, who has no other way to change the row.
CREATE FUNCTION app.finish_paper_check(
  p_submission uuid, p_result text, p_position int, p_reason text)
  RETURNS text
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, public
  AS $$
  DECLARE
    sub public.paper_submission;
    new_status text;
  BEGIN
    IF p_result NOT IN ('SAME', 'UNCLEAR', 'REFUSED') THEN
      RAISE EXCEPTION 'unknown result of a paper check: %', p_result;
    END IF;
    SELECT * INTO sub FROM public.paper_submission s
     WHERE s.id = p_submission AND s.submitter_id = app.user_id() AND s.status = 'CHECKING'
     FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;

    new_status := CASE p_result WHEN 'REFUSED' THEN 'REFUSED' ELSE 'IN_REVIEW' END;
    IF p_result = 'SAME' THEN
      -- One claim on a paper's authors at a time, as in decide_paper_review()
      PERFORM 1 FROM public.paper p WHERE p.id = sub.paper_id FOR NO KEY UPDATE;
      INSERT INTO public.paper_authorship (paper_id, user_id, position, source)
      VALUES (sub.paper_id, sub.submitter_id, p_position, 'NAME')
      ON CONFLICT DO NOTHING;
      IF FOUND THEN new_status := 'ACCEPTED'; END IF;
    END IF;

    UPDATE public.paper_submission s
       SET status = new_status, author_position = p_position,
           refusal_reason = CASE WHEN new_status = 'REFUSED' THEN p_reason END,
           updated_at = now()
     WHERE s.id = sub.id;
    IF new_status = 'IN_REVIEW' THEN
      INSERT INTO public.paper_review_item (id, reason, submission_id)
      VALUES (uuidv7(), 'AUTHOR_UNCLEAR', sub.id);
    END IF;
    RETURN new_status;
  END $$;
REVOKE ALL ON FUNCTION app.finish_paper_check(uuid, text, int, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.finish_paper_check(uuid, text, int, text) TO cedar_app;

-- The sweep belongs to no user, so it reads through this: ids only
CREATE FUNCTION app.stuck_paper_submissions(p_before timestamptz, p_max int)
  RETURNS TABLE (id uuid, submitter_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
  AS $$ SELECT s.id, s.submitter_id FROM public.paper_submission s
         WHERE s.status = 'CHECKING' AND s.created_at < p_before
         ORDER BY s.created_at LIMIT p_max $$;
REVOKE ALL ON FUNCTION app.stuck_paper_submissions(timestamptz, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.stuck_paper_submissions(timestamptz, int) TO cedar_app;

-- A paper found to be a dataset (type OTHER) leaves the search index, and one
-- that stops being OTHER comes back. Other type changes are not in the index.
DROP TRIGGER paper_search_outbox_update ON "paper";
CREATE TRIGGER paper_search_outbox_update
  AFTER UPDATE ON "paper"
  FOR EACH ROW
  WHEN ((OLD.title, OLD.abstract, OLD.year, OLD.citation_count, OLD.lookup_status, OLD.embedding_model, OLD.type IS NOT DISTINCT FROM 'OTHER')
    IS DISTINCT FROM (NEW.title, NEW.abstract, NEW.year, NEW.citation_count, NEW.lookup_status, NEW.embedding_model, NEW.type IS NOT DISTINCT FROM 'OTHER')) EXECUTE FUNCTION app.search_outbox_add('PAPER', 'id');
