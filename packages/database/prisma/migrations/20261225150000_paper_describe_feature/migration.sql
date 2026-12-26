SET lock_timeout = '5s';
-- Describing a new public paper is metered like every model call (AiService,
-- task-50): one more feature name, the same values as
-- packages/contracts/src/ai/ai-feature.schema.ts
ALTER TABLE "ai_run" DROP CONSTRAINT "ai_run_feature_check";
ALTER TABLE "ai_run"
  ADD CONSTRAINT "ai_run_feature_check"
    CHECK ("feature" IN ('PAPER_SUMMARY', 'PAPER_QUESTION', 'LIBRARY_QUESTION',
      'SEMANTIC_SEARCH', 'DIGEST', 'POST_ASSIST', 'SESSION_PREP',
      'ACHIEVEMENT_EXTRACT', 'PAPER_INDEX', 'PAPER_DESCRIBE'));
