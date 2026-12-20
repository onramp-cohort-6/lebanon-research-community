SET lock_timeout = '5s';

-- CreateTable
CREATE TABLE "invitation" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "user_id" UUID,
    "email" TEXT,
    "role" "membership_role" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "invited_by_id" UUID,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "accepted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "invitation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "invitation_token_hash_key" ON "invitation"("token_hash");

-- CreateIndex
CREATE INDEX "invitation_workspace_id_created_at_idx" ON "invitation"("workspace_id", "created_at");

-- CreateIndex
CREATE INDEX "invitation_user_id_idx" ON "invitation"("user_id");

-- CreateIndex
CREATE INDEX "invitation_invited_by_id_idx" ON "invitation"("invited_by_id");

-- AddForeignKey
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "user_account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (AGENTS.md: appended, needs a reviewer's
-- approval). Rules for task-14.
ALTER TABLE invitation
  ADD CONSTRAINT invitation_addressee_check
    CHECK (num_nonnulls(user_id, email) = 1),
  ADD CONSTRAINT invitation_email_lowercase_check
    CHECK (email = lower(email));

-- One invitation waiting per person and club, and per address and club;
-- accepted ones stay as history
CREATE UNIQUE INDEX invitation_one_open_per_user_key
  ON invitation (workspace_id, user_id) WHERE accepted_at IS NULL;
CREATE UNIQUE INDEX invitation_one_open_per_email_key
  ON invitation (workspace_id, email) WHERE accepted_at IS NULL;

-- Row-level security (docs/row-level-security.md, D12). cedar_app already has
-- its grants (ALTER DEFAULT PRIVILEGES); UPDATE is narrowed below.
ALTER TABLE invitation ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitation FORCE ROW LEVEL SECURITY;

-- Whether an invitation was sent to the user the transaction acts for: to
-- their account, or to their email address (proved by the sign-in link).
CREATE FUNCTION app.is_invitee(invited_user uuid, invited_email text)
  RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog, public
  AS $$ SELECT COALESCE(invited_user = app.user_id(), false)
    OR COALESCE(invited_email = (SELECT u.email FROM public.user_account u
                                 WHERE u.id = app.user_id()), false) $$;
REVOKE ALL ON FUNCTION app.is_invitee(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.is_invitee(uuid, text) TO cedar_app;

-- Read by an ADMIN of the club in scope, and by the person invited, who finds
-- it by its token before they have any club in scope.
CREATE POLICY invitation_select ON invitation FOR SELECT TO cedar_app
  USING ((workspace_id = (SELECT app.workspace_id()) AND (SELECT app.is_admin()))
    OR app.is_invitee(user_id, email));
-- Sent and withdrawn by an ADMIN; an accepted one can no longer be withdrawn.
CREATE POLICY invitation_insert ON invitation FOR INSERT TO cedar_app
  WITH CHECK (workspace_id = (SELECT app.workspace_id())
    AND (SELECT app.is_admin()) AND accepted_at IS NULL);
CREATE POLICY invitation_delete ON invitation FOR DELETE TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id())
    AND (SELECT app.is_admin()) AND accepted_at IS NULL);
-- Changed only by the person invited, and only to mark an open one accepted.
CREATE POLICY invitation_update ON invitation FOR UPDATE TO cedar_app
  USING (workspace_id = (SELECT app.workspace_id())
    AND app.is_invitee(user_id, email)
    AND accepted_at IS NULL AND expires_at > now())
  WITH CHECK (workspace_id = (SELECT app.workspace_id())
    AND app.is_invitee(user_id, email) AND accepted_at IS NOT NULL);
-- A policy cannot compare the old row with the new one, so the columns the app
-- may write are limited too: nobody changes the role or the rest of an offer.
REVOKE UPDATE ON invitation FROM cedar_app;
GRANT UPDATE (accepted_at, updated_at) ON invitation TO cedar_app;

-- membership_insert (20261219192016_row_level_security) with one more way in:
-- yourself, while an invitation to this club is open for you, with its role.
ALTER POLICY membership_insert ON membership
  WITH CHECK (
    workspace_id = (SELECT app.workspace_id()) AND (
      (SELECT app.is_admin())
      OR (user_id = (SELECT app.user_id()) AND (
           (role = 'MEMBER' AND EXISTS (SELECT 1 FROM public.workspace w
              WHERE w.id = membership.workspace_id AND w.join_policy = 'OPEN'))
        OR (role = 'ADMIN' AND EXISTS (SELECT 1 FROM public.workspace w
              WHERE w.id = membership.workspace_id
                AND w.founder_id = (SELECT app.user_id()))
           AND NOT EXISTS (SELECT 1 FROM public.membership m
              WHERE m.workspace_id = membership.workspace_id))
        OR EXISTS (SELECT 1 FROM public.invitation i
              WHERE i.workspace_id = membership.workspace_id
                AND i.role = membership.role
                AND i.accepted_at IS NULL AND i.expires_at > now()
                AND app.is_invitee(i.user_id, i.email))))));
