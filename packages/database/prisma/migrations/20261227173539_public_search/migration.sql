SET lock_timeout = '5s';
-- AlterTable
ALTER TABLE "paper" ADD COLUMN     "embedding" vector(1536),
ADD COLUMN     "embedding_model" TEXT;

-- CreateTable
CREATE TABLE "search_outbox" (
    "id" BIGSERIAL NOT NULL,
    "kind" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "search_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "search_query_embedding" (
    "query_hash" BYTEA NOT NULL,
    "model" TEXT NOT NULL,
    "embedding" vector(1536) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "search_query_embedding_pkey" PRIMARY KEY ("query_hash","model")
);

-- CreateIndex
CREATE INDEX "search_query_embedding_last_used_at_idx" ON "search_query_embedding"("last_used_at");

-- Everything below is raw SQL that Prisma cannot express (task-111).

ALTER TABLE "search_outbox"
  ADD CONSTRAINT "search_outbox_kind_check"
    CHECK ("kind" IN ('PAPER', 'PERSON', 'CLUB', 'INSTITUTION'));

-- One more metered feature, the same values as
-- packages/contracts/src/ai/ai-feature.schema.ts
ALTER TABLE "ai_run" DROP CONSTRAINT "ai_run_feature_check";
ALTER TABLE "ai_run"
  ADD CONSTRAINT "ai_run_feature_check"
    CHECK ("feature" IN ('PAPER_SUMMARY', 'PAPER_QUESTION', 'LIBRARY_QUESTION',
      'SEMANTIC_SEARCH', 'DIGEST', 'POST_ASSIST', 'SESSION_PREP',
      'ACHIEVEMENT_EXTRACT', 'PAPER_INDEX', 'PAPER_DESCRIBE', 'PAPER_EMBED'));

-- Papers that still need an embedding. A change of EMBEDDING_MODEL comes with
-- a migration that empties embedding_model, which puts every paper back here
CREATE INDEX "paper_embedding_pending_idx" ON "paper" ("id")
  WHERE "embedding_model" IS NULL AND "lookup_status" = 'FOUND';

CREATE FUNCTION app.paper_embedding_reset() RETURNS trigger
  LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.embedding := NULL;
  NEW.embedding_model := NULL;
  RETURN NEW;
END $$;
CREATE TRIGGER paper_embedding_reset
  BEFORE UPDATE OF title, abstract ON "paper"
  FOR EACH ROW
  WHEN ((OLD.title, OLD.abstract) IS DISTINCT FROM (NEW.title, NEW.abstract))
  EXECUTE FUNCTION app.paper_embedding_reset();

-- The outbox. Triggers, not calls in the services: about ten services and some
-- raw SQL write this data, and deletes cascade, so a call would be forgotten.
-- Arguments: the kind, and the column that holds the entity's id.
-- Rows are only added, never updated: two transactions never wait here.
CREATE FUNCTION app.search_outbox_add() RETURNS trigger
  LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  entity uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    EXECUTE pg_catalog.format('SELECT ($1).%I', TG_ARGV[1]) INTO entity USING OLD;
  ELSE
    EXECUTE pg_catalog.format('SELECT ($1).%I', TG_ARGV[1]) INTO entity USING NEW;
  END IF;
  INSERT INTO public.search_outbox (kind, entity_id) VALUES (TG_ARGV[0], entity);
  RETURN NULL;
END $$;

-- An institution's name is on its people's documents too
CREATE FUNCTION app.search_outbox_add_institution_people() RETURNS trigger
  LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  INSERT INTO public.search_outbox (kind, entity_id)
  SELECT 'PERSON', a.user_id FROM public.affiliation a
   WHERE a.organization_id = NEW.id AND a.is_primary;
  RETURN NULL;
END $$;

CREATE TRIGGER paper_search_outbox
  AFTER INSERT OR DELETE ON "paper"
  FOR EACH ROW EXECUTE FUNCTION app.search_outbox_add('PAPER', 'id');
CREATE TRIGGER paper_search_outbox_update
  AFTER UPDATE ON "paper"
  FOR EACH ROW
  WHEN ((OLD.title, OLD.abstract, OLD.year, OLD.citation_count, OLD.lookup_status, OLD.embedding_model)
    IS DISTINCT FROM (NEW.title, NEW.abstract, NEW.year, NEW.citation_count, NEW.lookup_status, NEW.embedding_model)) EXECUTE FUNCTION app.search_outbox_add('PAPER', 'id');

CREATE TRIGGER paper_author_search_outbox
  AFTER INSERT OR DELETE ON "paper_author"
  FOR EACH ROW EXECUTE FUNCTION app.search_outbox_add('PAPER', 'paper_id');
CREATE TRIGGER paper_author_search_outbox_update
  AFTER UPDATE ON "paper_author"
  FOR EACH ROW
  WHEN (OLD.name IS DISTINCT FROM NEW.name) EXECUTE FUNCTION app.search_outbox_add('PAPER', 'paper_id');

CREATE TRIGGER paper_subtopic_search_outbox
  AFTER INSERT OR DELETE ON "paper_subtopic"
  FOR EACH ROW EXECUTE FUNCTION app.search_outbox_add('PAPER', 'paper_id');

CREATE TRIGGER user_account_search_outbox
  AFTER INSERT OR DELETE ON "user_account"
  FOR EACH ROW EXECUTE FUNCTION app.search_outbox_add('PERSON', 'id');
CREATE TRIGGER user_account_search_outbox_update
  AFTER UPDATE ON "user_account"
  FOR EACH ROW
  WHEN ((OLD.name, OLD.onboarded_at)
    IS DISTINCT FROM (NEW.name, NEW.onboarded_at)) EXECUTE FUNCTION app.search_outbox_add('PERSON', 'id');

CREATE TRIGGER researcher_profile_search_outbox
  AFTER INSERT OR DELETE ON "researcher_profile"
  FOR EACH ROW EXECUTE FUNCTION app.search_outbox_add('PERSON', 'user_id');
CREATE TRIGGER researcher_profile_search_outbox_update
  AFTER UPDATE ON "researcher_profile"
  FOR EACH ROW
  WHEN ((OLD.headline, OLD.city, OLD.is_abroad)
    IS DISTINCT FROM (NEW.headline, NEW.city, NEW.is_abroad)) EXECUTE FUNCTION app.search_outbox_add('PERSON', 'user_id');

CREATE TRIGGER affiliation_search_outbox
  AFTER INSERT OR DELETE ON "affiliation"
  FOR EACH ROW EXECUTE FUNCTION app.search_outbox_add('PERSON', 'user_id');
CREATE TRIGGER affiliation_search_outbox_update
  AFTER UPDATE ON "affiliation"
  FOR EACH ROW
  WHEN ((OLD.organization_id, OLD.is_primary)
    IS DISTINCT FROM (NEW.organization_id, NEW.is_primary)) EXECUTE FUNCTION app.search_outbox_add('PERSON', 'user_id');

CREATE TRIGGER researcher_interest_search_outbox
  AFTER INSERT OR DELETE ON "researcher_interest"
  FOR EACH ROW EXECUTE FUNCTION app.search_outbox_add('PERSON', 'user_id');

CREATE TRIGGER achievement_search_outbox
  AFTER INSERT OR DELETE ON "achievement"
  FOR EACH ROW EXECUTE FUNCTION app.search_outbox_add('PERSON', 'user_id');
CREATE TRIGGER achievement_search_outbox_update
  AFTER UPDATE ON "achievement"
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION app.search_outbox_add('PERSON', 'user_id');

CREATE TRIGGER workspace_search_outbox
  AFTER INSERT OR DELETE ON "workspace"
  FOR EACH ROW EXECUTE FUNCTION app.search_outbox_add('CLUB', 'id');
CREATE TRIGGER workspace_search_outbox_update
  AFTER UPDATE ON "workspace"
  FOR EACH ROW
  WHEN ((OLD.name, OLD.description, OLD.rank_score)
    IS DISTINCT FROM (NEW.name, NEW.description, NEW.rank_score)) EXECUTE FUNCTION app.search_outbox_add('CLUB', 'id');

CREATE TRIGGER workspace_subtopic_search_outbox
  AFTER INSERT OR DELETE ON "workspace_subtopic"
  FOR EACH ROW EXECUTE FUNCTION app.search_outbox_add('CLUB', 'workspace_id');

CREATE TRIGGER organization_search_outbox
  AFTER INSERT OR DELETE ON "organization"
  FOR EACH ROW EXECUTE FUNCTION app.search_outbox_add('INSTITUTION', 'id');
CREATE TRIGGER organization_search_outbox_update
  AFTER UPDATE ON "organization"
  FOR EACH ROW
  WHEN ((OLD.name, OLD.short_name, OLD.status)
    IS DISTINCT FROM (NEW.name, NEW.short_name, NEW.status)) EXECUTE FUNCTION app.search_outbox_add('INSTITUTION', 'id');

CREATE TRIGGER organization_people_search_outbox
  AFTER UPDATE ON "organization"
  FOR EACH ROW
  WHEN ((OLD.name, OLD.short_name) IS DISTINCT FROM (NEW.name, NEW.short_name))
  EXECUTE FUNCTION app.search_outbox_add_institution_people();
