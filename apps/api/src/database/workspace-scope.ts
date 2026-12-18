import { Prisma, type PrismaClient } from '@repo/db';

type Args = Record<string, unknown>;

const CREATE_OPERATIONS = new Set([
  'create',
  'createMany',
  'createManyAndReturn',
]);
const UPDATE_OPERATIONS = new Set([
  'update',
  'updateMany',
  'updateManyAndReturn',
]);

const scalarFields = Prisma as unknown as Record<
  string,
  Record<string, string> | undefined
>;

/**
 * The column that ties a model's rows to one workspace, or null for a public
 * model. Any model with a `workspaceId` column is a tenant table, so a new one
 * is scoped without a change here.
 */
export function tenantColumn(model: string): 'id' | 'workspaceId' | null {
  if (model === Prisma.ModelName.Workspace) return 'id';
  return scalarFields[`${model}ScalarFieldEnum`]?.workspaceId
    ? 'workspaceId'
    : null;
}

/**
 * A row may name the scoped workspace or none; any other value would read or
 * move data across tenants, which is a bug, so it fails loudly.
 */
function checkRow(row: unknown, column: string, workspaceId: string): Args {
  const fields = (row ?? {}) as Args;
  const value = fields[column];
  if (value !== undefined && value !== workspaceId) {
    throw new Error(
      `forWorkspace(${workspaceId}): ${column} ${JSON.stringify(value)} is another workspace`,
    );
  }
  if (column === 'workspaceId' && 'workspace' in fields) {
    throw new Error(
      `forWorkspace(${workspaceId}): set no workspace relation, the scope sets workspaceId`,
    );
  }
  return fields;
}

/** The query arguments with the workspace filter added to a tenant model. */
export function scopeArgs(
  model: string,
  operation: string,
  args: Args | undefined,
  workspaceId: string,
): Args {
  const scoped: Args = { ...args };
  const column = tenantColumn(model);
  if (!column) return scoped;

  const withWorkspace = (row: unknown): Args => ({
    ...checkRow(row, column, workspaceId),
    [column]: workspaceId,
  });

  if (CREATE_OPERATIONS.has(operation)) {
    if (column === 'id') {
      throw new Error(
        'Create a workspace outside forWorkspace: a scope cannot make a new tenant',
      );
    }
    scoped.data = Array.isArray(scoped.data)
      ? scoped.data.map(withWorkspace)
      : withWorkspace(scoped.data);
    return scoped;
  }

  // Every other operation takes a where, unique ones included: Prisma accepts
  // an AND next to the unique key. ANDed, not overwritten, so a filter that
  // names another workspace finds nothing instead of this workspace's rows.
  const where = (scoped.where ?? {}) as Args;
  const and = where.AND === undefined ? [] : [where.AND].flat();
  scoped.where = { ...where, AND: [...and, { [column]: workspaceId }] };
  if (UPDATE_OPERATIONS.has(operation))
    checkRow(scoped.data, column, workspaceId);
  if (operation === 'upsert') {
    scoped.create = withWorkspace(scoped.create);
    checkRow(scoped.update, column, workspaceId);
  }
  return scoped;
}

/**
 * Filters every query on a tenant model to one workspace. Used only through
 * `PrismaService.forWorkspace`, which also sets `app.workspace_id` for RLS.
 */
export const workspaceScope = (workspaceId: string) =>
  Prisma.defineExtension({
    name: 'workspaceScope',
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          return query(scopeArgs(model, operation, args, workspaceId));
        },
      },
    },
  });

/** A client whose every tenant query is filtered to one workspace. */
export const scopedClient = (prisma: PrismaClient, workspaceId: string) =>
  prisma.$extends(workspaceScope(workspaceId));

type ScopedClient = ReturnType<typeof scopedClient>;

/** The client a `forWorkspace` callback gets: every tenant query is filtered. */
export type WorkspaceTx = Parameters<
  Parameters<ScopedClient['$transaction']>[0]
>[0];
