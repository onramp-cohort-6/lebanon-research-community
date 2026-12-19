---
name: cedarscholar-database
description: Use when adding a table, column or index, writing a Prisma migration, investigating a slow query, paginating a list, or writing any read-then-write that two requests could race on in CedarScholar. Indexing criteria, EXPLAIN, the order of optimizations, safe migrations and race-free updates, from the course's Database Performance Handbook (DBP).
---

# Database performance and safe changes (CedarScholar)

Source: _Database Performance and Reliability Handbook_ (cited as `DBP §n`). The repo's own rules come first: `AGENTS.md` (Prisma section), `docs/DATABASE_DESIGN.md` §10 and `docs/schema-review.md`. This skill adds the handbook's reasoning on top. For deeper Postgres material, the `postgres` skill has references.

## Indexes (DBP §2)

- **Create one for two reasons only.** Either preventive, on a foreign key or a column you filter, join or sort on (Postgres does not index foreign keys by itself), or because real query statistics show you need it.
- **All three must hold before adding one** (DBP §2.5): the query is heavy or frequent, it returns a small share of the rows, and no existing index already covers it.
  - A composite index serves its leftmost columns. Tenant indexes start with `workspace_id` (`docs/schema-review.md`), so `(workspace_id, created_at)` already serves `WHERE workspace_id = $1`, and a separate `@@index([workspaceId])` next to it is redundant.
- **Every index slows writes.** In the handbook's demo, one composite index made a 100k-row insert about 30% slower (DBP §3.2). Index what the workload needs and nothing more.
- **Rank queries by total time** (calls × mean), not by their slowest run (DBP §2.3). `pg_stat_statements` is on in our Compose file:

  ```sql
  SELECT query, calls, mean_exec_time, total_exec_time
  FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 10;
  -- indexes never used since stats reset: candidates to drop
  SELECT relname, indexrelname, idx_scan FROM pg_stat_user_indexes WHERE idx_scan = 0;
  ```

- **Indexes come from migrations only** (DBP §2.6). If one was created by hand in an emergency, capture it in a migration straight away. `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` must print an empty migration.

## Read the plan before and after (DBP §3)

Run `EXPLAIN (ANALYZE, BUFFERS)` on the real query, with realistic data, before and after a change.

| In the plan                  | Means                                                           |
| ---------------------------- | --------------------------------------------------------------- |
| `Seq Scan` on a large table  | Warning sign. It's fine on small tables.                        |
| `Index Scan` / `Index Only Scan` | The index is used.                                          |
| `Rows Removed by Filter` high | Wasted reads: an index or a better filter is missing.          |
| `Buffers: shared read`        | Pages read from disk rather than memory.                       |

To see what Prisma sends, log the query in a test or run it with `prisma.$queryRaw` and `EXPLAIN`.

## When something is slow, go in this order (DBP §5)

1. Fix the query: select only the fields you need (`select`, not whole rows), remove N+1 loops (`include` or one `findMany` with `in`), and drop joins you don't need.
2. Add or adjust an index, based on evidence.
3. Paginate. Never return an unbounded list.
4. Add more CPU or memory.
5. Use a materialized view for heavy aggregates that are read often, like a leaderboard (task-35). It's raw SQL in a migration, with a scheduled `REFRESH`.
6. Add read replicas. 7. Partition. 8. Shard.

Steps 6 to 8 are not for this project. Your global doctrine has the same order: a slow query goes to `schema-specialist` before anyone mentions a cache.

## Pagination (DBP §5.1)

- `OFFSET` reads and throws away every skipped row, so deep pages get slow.
- Use keyset (cursor) pagination for lists that grow, the way connections already do: `where: { id: { gt: cursor } }, orderBy: { id: 'asc' }, take: n + 1`. UUIDv7 keys sort by creation time, so `id` works as a cursor.

## Races: check-then-write is a bug (DBP §9)

A transaction alone does not stop two requests from reading the same row and both acting on it (Read Committed). Joining a club with a member cap, accepting a request, verifying an achievement and redeeming an invite are all exposed.

Prefer, in this order:

1. **A conditional update that checks and writes in one statement** (DBP §9.3 option B). Then check the count:

   ```ts
   const { count } = await prisma.connection.updateMany({
     where: { id, status: 'PENDING', userLowId: me }, // the condition
     data: { status: 'ACCEPTED' },
   });
   if (count === 0) throw new ConflictException('This request was already answered');
   ```

2. **A unique constraint** that makes the database refuse the duplicate. Catch Prisma's `P2002` error and turn it into a `409`.
3. **`SELECT ... FOR UPDATE`** inside `prisma.$transaction` with `$queryRaw`, when several rows must change together.
4. **`Serializable` isolation**, with retry on failure. Last resort.

## Migrations on a live database (DBP §10–11)

- `SET lock_timeout = '5s';` is the first line of every migration (`AGENTS.md`). A blocked `ALTER` then fails instead of queuing every query behind it.
- **Never rename or retype a column in one deploy.** Expand and contract, one deploy per step:
  1. add the new column,
  2. write to both,
  3. backfill,
  4. read from the new one,
  5. stop writing the old one,
  6. drop it.

  Prisma's `@map` lets the field keep its name while the column changes.
- Each step must stay compatible with the version of the app that is still running.

## Infrastructure (DBP §4)

- Docker Postgres is for local and CI only. Production uses a managed Postgres with tested backups and restores (`production-readiness` checks it).
- With serverless Postgres (Neon and similar), you pay for usage, so set a spending limit.

## Checklist

- [ ] Each new foreign key is covered by an index or a unique key, and tenant indexes start with `workspace_id`
- [ ] No index duplicates the leftmost columns of another
- [ ] `EXPLAIN (ANALYZE, BUFFERS)` was read for any new heavy query
- [ ] Lists are paginated with a cursor
- [ ] Every read-then-write is a conditional update, a unique constraint or a row lock
- [ ] The migration starts with `lock_timeout`, and breaking changes use expand and contract
