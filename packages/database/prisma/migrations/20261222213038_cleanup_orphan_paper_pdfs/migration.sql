SET lock_timeout = '5s';

-- Raw SQL Prisma cannot express (task-75)

-- The hourly file cleanup (files.service.ts): uploads never completed, avatars
-- no one uses, and paper PDFs no paper points at, with their owner so each is
-- then removed in forUser. The composite key keeps a paper's PDF in the paper's
-- own workspace, so matching both columns misses no paper and uses the unique
-- index on workspace_paper (workspace_id, pdf_file_id).
CREATE OR REPLACE FUNCTION app.abandoned_files(cutoff timestamptz, max_rows int)
  RETURNS TABLE (id uuid, object_key text, owner_id uuid, workspace_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
  AS $$
    SELECT f.id, f.object_key, f.owner_id, f.workspace_id
    FROM public.stored_file f
    WHERE (f.status = 'PENDING' AND f.created_at < cutoff)
       OR (f.status = 'READY' AND f.purpose = 'AVATAR' AND f.uploaded_at < cutoff
           AND NOT EXISTS (SELECT 1 FROM public.user_account u
                           WHERE u.avatar_file_id = f.id))
       OR (f.status = 'READY' AND f.purpose = 'PAPER_PDF' AND f.uploaded_at < cutoff
           AND NOT EXISTS (SELECT 1 FROM public.workspace_paper p
                           WHERE p.workspace_id = f.workspace_id
                             AND p.pdf_file_id = f.id))
    LIMIT max_rows $$;
REVOKE ALL ON FUNCTION app.abandoned_files(timestamptz, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.abandoned_files(timestamptz, int) TO cedar_app;
