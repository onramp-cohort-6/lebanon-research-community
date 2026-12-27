SET lock_timeout = '5s';

-- This is an empty migration.

-- Raw SQL Prisma cannot express (task-55)

-- An institution that has an admin of the whole of it never loses the last
-- one, whatever removes the row: the API, or a deleted user account, whose
-- admin rows cascade. Checked at commit, so one transaction may replace the
-- last admin, or delete the institution with its admins.
CREATE FUNCTION app.keep_institution_admin() RETURNS trigger LANGUAGE plpgsql
  SET search_path = pg_catalog, public
  AS $$
BEGIN
  -- Two transactions that each remove one of two admins would not see each
  -- other's delete: they queue on the institution, and the second one counts
  -- after the first has committed.
  PERFORM 1 FROM public.organization o
    WHERE o.id = OLD.organization_id FOR NO KEY UPDATE;
  IF FOUND AND NOT EXISTS (
    SELECT 1 FROM public.organization_admin a
    WHERE a.organization_id = OLD.organization_id AND a.unit_id IS NULL
  ) THEN
    RAISE EXCEPTION 'institution % needs at least one admin', OLD.organization_id
      USING ERRCODE = 'check_violation',
            CONSTRAINT = 'organization_admin_keep_one',
            HINT = 'Name another admin of the whole institution first.';
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION app.keep_institution_admin() FROM PUBLIC;

CREATE CONSTRAINT TRIGGER organization_admin_keep_one
  AFTER DELETE OR UPDATE OF organization_id, unit_id ON organization_admin
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (OLD.unit_id IS NULL)
  EXECUTE FUNCTION app.keep_institution_admin();
