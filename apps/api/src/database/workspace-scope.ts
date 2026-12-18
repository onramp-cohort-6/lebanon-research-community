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

type Column = 'id' | 'workspaceId';

const scalarEnums = Prisma as unknown as Record<
  string,
  Record<string, string> | undefined
>;

/** A model's own columns; any other field in write data is a relation. */
function scalarFields(model: string): Record<string, string> {
  return scalarEnums[`${model}ScalarFieldEnum`] ?? {};
}

/**
 * The column that ties a model's rows to one workspace, or null for a public
 * model. Any model with a `workspaceId` column is a tenant table, so a new one
 * is scoped without a change here.
 */
export function tenantColumn(model: string): Column | null {
  if (model === Prisma.ModelName.Workspace) return 'id';
  return scalarFields(model).workspaceId ? 'workspaceId' : null;
}

const refuse = (workspaceId: string, reason: string) =>
  new Error(`forWorkspace(${workspaceId}): ${reason}`);

/** `{ connect: { id: workspaceId } }` and nothing else. */
function connectsTo(value: unknown, workspaceId: string): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const { connect, ...rest } = value as Args;
  if (Object.keys(rest).length > 0) return false;
  if (typeof connect !== 'object' || connect === null) return false;
  const keys = Object.keys(connect);
  return (
    keys.length === 1 &&
    keys[0] === 'id' &&
    (connect as Args).id === workspaceId
  );
}

/**
 * Checks one row of write data against the scope and says whether it uses
 * relations (Prisma's "checked" input), which decides how the workspace is
 * set. The filter covers only the top-level model, so nested writes would
 * escape it: `tx.user.update({ data: { memberships: { deleteMany: {} } } })`
 * would empty the user's memberships in every workspace. They are refused;
 * the one exception is `connect` from a tenant row, which links a row by its
 * key and writes nothing in the other table.
 */
function checkWrite(
  model: string,
  column: Column | null,
  row: unknown,
  workspaceId: string,
): { fields: Args; usesRelations: boolean } {
  const fields = (row ?? {}) as Args;
  const scalars = scalarFields(model);
  let usesRelations = false;
  for (const [field, value] of Object.entries(fields)) {
    if (field in scalars || value === undefined) continue;
    if (column === 'workspaceId' && field === 'workspace') {
      if (!connectsTo(value, workspaceId)) {
        throw refuse(
          workspaceId,
          `${model}.workspace must connect this workspace`,
        );
      }
    } else {
      const operations = Object.keys(value ?? {});
      if (!column || operations.some((operation) => operation !== 'connect')) {
        throw refuse(
          workspaceId,
          `nested ${operations.join('/')} through ${model}.${field} is not scoped: write that table with its own call`,
        );
      }
    }
    usesRelations = true;
  }
  const value = column ? fields[column] : undefined;
  if (value !== undefined && value !== workspaceId) {
    throw refuse(
      workspaceId,
      `${column} ${JSON.stringify(value)} is another workspace`,
    );
  }
  return { fields, usesRelations };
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
  const check = (row: unknown) => checkWrite(model, column, row, workspaceId);

  if (!column) {
    // A public model is not filtered, but its writes must not reach a tenant
    // table through a relation
    [scoped.data, scoped.create, scoped.update].flat().forEach(check);
    return scoped;
  }

  // Prisma takes the workspace either as the scalar or, when the row already
  // sets relations, as a relation: the two forms cannot be mixed in one row
  const withWorkspace = (row: unknown): Args => {
    const { fields, usesRelations } = check(row);
    if (!usesRelations) return { ...fields, [column]: workspaceId };
    const relationForm: Args = { ...fields };
    delete relationForm[column];
    return { ...relationForm, workspace: { connect: { id: workspaceId } } };
  };

  if (CREATE_OPERATIONS.has(operation)) {
    if (column === 'id') {
      throw refuse(
        workspaceId,
        'create a workspace outside forWorkspace, a scope cannot make a new tenant',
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
  if (UPDATE_OPERATIONS.has(operation)) check(scoped.data);
  if (operation === 'upsert') {
    scoped.create = withWorkspace(scoped.create);
    check(scoped.update);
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
