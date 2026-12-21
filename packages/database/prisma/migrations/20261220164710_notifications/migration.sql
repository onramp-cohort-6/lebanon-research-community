SET lock_timeout = '5s';

-- CreateTable
CREATE TABLE "notification" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "workspace_id" UUID,
    "kind" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "idempotency_key" TEXT NOT NULL,
    "email_status" TEXT NOT NULL DEFAULT 'NONE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "notification_idempotency_key_key" ON "notification"("idempotency_key");

-- CreateIndex
CREATE INDEX "notification_user_id_created_at_idx" ON "notification"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "notification_workspace_id_idx" ON "notification"("workspace_id");

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (task-52): CHECKs, partial indexes, row-level
-- security and the SECURITY DEFINER functions through which a notification is
-- written and its email handled. Design: ARCHITECTURE.md "Notifications".
ALTER TABLE "notification"
  ADD CONSTRAINT "notification_kind_check"
    CHECK (kind IN ('CONNECTION_REQUEST', 'CONNECTION_ACCEPTED', 'JOIN_REQUEST',
      'JOIN_APPROVED', 'JOIN_REFUSED', 'ROLE_CHANGED', 'ACHIEVEMENT_VERIFIED',
      'ACHIEVEMENT_REJECTED')),
  ADD CONSTRAINT "notification_email_status_check"
    CHECK (email_status IN ('NONE', 'PENDING', 'SENT', 'SKIPPED')),
  ADD CONSTRAINT "notification_text_check" CHECK (char_length(text) <= 300),
  ADD CONSTRAINT "notification_href_check" CHECK (href LIKE '/%');

-- The unread badge, and the sweeper's queue of emails not yet handled
CREATE INDEX "notification_unread_idx" ON "notification" (user_id) WHERE NOT read;
CREATE INDEX "notification_pending_email_idx" ON "notification" (created_at)
  WHERE email_status = 'PENDING';

-- A person reads and marks their own notifications. A club's notifications
-- disappear for someone who left it, except a refusal, which is meant for a
-- person who is not (and may never be) a member. Nothing is inserted or
-- deleted as cedar_app: rows are written by app.notify, below.
ALTER TABLE "notification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notification" FORCE ROW LEVEL SECURITY;
CREATE POLICY notification_select ON "notification" FOR SELECT TO cedar_app
  USING (user_id = (SELECT app.user_id())
    AND (workspace_id IS NULL OR kind = 'JOIN_REFUSED'
         OR app.is_member_of(workspace_id)));
CREATE POLICY notification_update ON "notification" FOR UPDATE TO cedar_app
  USING (user_id = (SELECT app.user_id()))
  WITH CHECK (user_id = (SELECT app.user_id()));

-- Writes a notification inside the caller's transaction. A second call with
-- the same key does nothing and returns NULL, so a re-run never notifies twice.
-- The key is a UUIDv7 made here, as Prisma would (the column has no default).
CREATE FUNCTION app.notify(
  p_user uuid, p_workspace uuid, p_kind text, p_text text, p_href text,
  p_key text, p_email boolean)
  RETURNS uuid
  LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, public
  AS $$
    INSERT INTO public.notification
      (id, user_id, workspace_id, kind, text, href, idempotency_key, email_status)
    VALUES (uuidv7(), p_user, p_workspace, p_kind, p_text, p_href, p_key,
      CASE WHEN p_email THEN 'PENDING' ELSE 'NONE' END)
    ON CONFLICT (idempotency_key) DO NOTHING
    RETURNING id $$;
REVOKE ALL ON FUNCTION app.notify(uuid, uuid, text, text, text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.notify(uuid, uuid, text, text, text, text, boolean) TO cedar_app;

-- What the email job needs, only while the email is still PENDING. A refusal
-- goes to a person who is not a member, so it counts as still_member.
CREATE FUNCTION app.notification_email(p_id uuid)
  RETURNS TABLE (user_id uuid, workspace_id uuid, kind text, text text,
    href text, email text, name text, still_member boolean)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
  AS $$
    SELECT n.user_id, n.workspace_id, n.kind, n.text, n.href, u.email, u.name,
      (n.workspace_id IS NULL OR n.kind = 'JOIN_REFUSED'
       OR EXISTS (SELECT 1 FROM public.membership m
                  WHERE m.workspace_id = n.workspace_id AND m.user_id = n.user_id))
    FROM public.notification n
    JOIN public.user_account u ON u.id = n.user_id
    WHERE n.id = p_id AND n.email_status = 'PENDING' $$;
REVOKE ALL ON FUNCTION app.notification_email(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.notification_email(uuid) TO cedar_app;

-- Closes a PENDING email as SENT or SKIPPED; a row already closed is left alone.
CREATE FUNCTION app.set_notification_email(p_id uuid, p_status text)
  RETURNS void
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, public
  AS $$
  BEGIN
    IF p_status NOT IN ('SENT', 'SKIPPED') THEN
      RAISE EXCEPTION 'notification email status must be SENT or SKIPPED, got %', p_status;
    END IF;
    UPDATE public.notification SET email_status = p_status
    WHERE id = p_id AND email_status = 'PENDING';
  END $$;
REVOKE ALL ON FUNCTION app.set_notification_email(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.set_notification_email(uuid, text) TO cedar_app;

-- The sweeper: emails whose job the queue may have missed, oldest first.
CREATE FUNCTION app.pending_notification_emails(p_before timestamptz, p_max int)
  RETURNS TABLE (id uuid, workspace_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
  AS $$
    SELECT n.id, n.workspace_id FROM public.notification n
    WHERE n.email_status = 'PENDING' AND n.created_at < p_before
    ORDER BY n.created_at
    LIMIT p_max $$;
REVOKE ALL ON FUNCTION app.pending_notification_emails(timestamptz, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.pending_notification_emails(timestamptz, int) TO cedar_app;
