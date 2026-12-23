SET lock_timeout = '5s';
-- This is an empty migration.

-- Raw SQL Prisma cannot express (task-74)
-- The sweep for lookups stuck in PENDING reads only those, oldest first
CREATE INDEX paper_lookup_pending_idx ON paper (created_at) WHERE lookup_status = 'PENDING';
